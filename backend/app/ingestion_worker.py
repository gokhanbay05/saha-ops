from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen

from sqlalchemy.orm import Session

from app.absa_engine import classify_reviews_batch
from app.database import SessionLocal
from app.models import (
    AbsaGoldDataset,
    Branch,
    BranchOperationalMetric,
    DataSourceConnector,
    IngestionRunLog,
    Review,
    ReviewAspect,
    WorkspaceConfig,
    utcnow,
)
from app.routers.mock_provider_router import DEFAULT_DEMO_API_KEY

logger = logging.getLogger(__name__)

MAX_LIVE_REVIEWS = 150
AUTO_PAUSE_MINUTES = 15
LOOP_TICK_SEC = 5

_worker_task: asyncio.Task[None] | None = None


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _with_query_param(url: str, key: str, value: str) -> str:
    parts = urlsplit(url)
    params = dict(parse_qsl(parts.query, keep_blank_values=True))
    params[key] = value
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(params), parts.fragment))


def _resolve_self_base_url() -> str:
    """Resolve local API base URL dynamically so demo mock polling works on any port (e.g. Render $PORT)."""
    explicit = os.getenv("SELF_BASE_URL", "").strip().rstrip("/")
    if explicit:
        return explicit
    port = os.getenv("PORT", "8000").strip() or "8000"
    return f"http://127.0.0.1:{port}"


def _rewrite_local_mock_url(url: str) -> str:
    """Rewrite legacy localhost:8000 mock-provider URLs to the active server port at request time."""
    for legacy_prefix in ("http://127.0.0.1:8000/mock-provider/", "http://localhost:8000/mock-provider/"):
        if url.startswith(legacy_prefix):
            return f"{_resolve_self_base_url()}/mock-provider/{url[len(legacy_prefix):]}"
    return url


def _fetch_json_sync(url: str, api_key: str, timeout: float = 10.0) -> dict[str, Any]:
    url = _rewrite_local_mock_url(url)
    headers = {"Accept": "application/json", "User-Agent": "Saha-QSR-Ingestion/1.0"}
    if api_key:
        headers["X-API-Key"] = api_key
    req = Request(url, headers=headers, method="GET")
    try:
        with urlopen(req, timeout=timeout) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
            if not isinstance(parsed, dict):
                raise RuntimeError("Uç nokta JSON nesnesi döndürmedi.")
            return parsed
    except HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")[:200] if exc.fp else ""
        raise RuntimeError(f"HTTP {exc.code} hatası: {body or exc.reason}") from exc
    except URLError as exc:
        raise RuntimeError(f"Bağlantı hatası: {exc.reason}") from exc
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"Geçersiz JSON yanıtı: {exc}") from exc


def ensure_default_workspace_and_connectors(db: Session) -> WorkspaceConfig:
    """Create default WorkspaceConfig and 2 inactive DataSourceConnector rows if missing."""
    changed = False
    cebeci = db.query(Branch).filter(Branch.code == "BK-CEBECI").first()
    fallback = cebeci or db.query(Branch).filter(Branch.is_active.is_(True)).order_by(Branch.id.asc()).first()
    default_branch_id = fallback.id if fallback else None

    ws = db.query(WorkspaceConfig).filter(WorkspaceConfig.id == 1).first()
    if ws is None:
        ws = WorkspaceConfig(id=1, is_demo_mode=True, brand_name="saha", demo_scenario="normal", demo_target_branch_id=default_branch_id)
        db.add(ws)
        changed = True
    elif ws.demo_target_branch_id is None and default_branch_id is not None:
        ws.demo_target_branch_id = default_branch_id
        changed = True

    # Upgrade legacy single "reviews" connector into 3 per-platform connectors seamlessly
    legacy = db.query(DataSourceConnector).filter(DataSourceConnector.source_type == "reviews").first()
    if legacy is not None:
        db.delete(legacy)
        db.flush()
        changed = True

    # Only seed mock-provider connectors in Demo mode — never pollute fresh custom tenants!
    if ws.is_demo_mode:
        base = _resolve_self_base_url()
        defaults = [
            ("reviews_yemeksepeti", "Yemeksepeti Yorum API", f"{base}/mock-provider/v1/reviews?platform=yemeksepeti", 20, 2),
            ("reviews_trendyol", "Trendyol Yemek Yorum API", f"{base}/mock-provider/v1/reviews?platform=trendyol", 20, 2),
            ("reviews_migros", "Migros Yemek Yorum API", f"{base}/mock-provider/v1/reviews?platform=migros", 25, 2),
            ("pos_kds", "POS / KDS Operasyon Telemetrisi", f"{base}/mock-provider/v1/pos-metrics", 30, 15),
        ]
        existing_types = {c.source_type for c in db.query(DataSourceConnector).all()}
        for src_type, name, url, interval, batch in defaults:
            if src_type not in existing_types:
                db.add(DataSourceConnector(
                    name=name, source_type=src_type, endpoint_url=url, api_key=DEFAULT_DEMO_API_KEY,
                    poll_interval_sec=interval, batch_size=batch, is_active=False, last_status="idle",
                ))
                changed = True

    if changed:
        db.commit()
        db.refresh(ws)
    return ws


def test_connector_endpoint(endpoint_url: str, api_key: str) -> dict[str, Any]:
    """Check REST connectivity and payload shape for a connector URL."""
    started = time.perf_counter()
    try:
        payload = _fetch_json_sync(endpoint_url.strip(), (api_key or "").strip(), timeout=10.0)
        latency_ms = int((time.perf_counter() - started) * 1000)
        items = payload.get("items")
        if isinstance(items, list):
            return {"ok": True, "latency_ms": latency_ms, "sample_count": len(items),
                    "message": f"Bağlantı başarılı ({len(items)} örnek kayıt doğrulandı)."}
        if payload.get("status") == "ok":
            return {"ok": True, "latency_ms": latency_ms, "sample_count": 1, "message": "Sağlık kontrolü başarılı."}
        return {"ok": True, "latency_ms": latency_ms, "sample_count": 0,
                "message": "Uç nokta erişilebilir ancak 'items' listesi bulunamadı."}
    except Exception as exc:
        return {"ok": False, "latency_ms": int((time.perf_counter() - started) * 1000),
                "sample_count": 0, "message": str(exc)[:300]}


def _enforce_live_review_cap(db: Session) -> int:
    """Keep live stream reviews within MAX_LIVE_REVIEWS by evicting oldest live rows."""
    overflow = db.query(Review).filter(Review.is_live_stream.is_(True)).count() - MAX_LIVE_REVIEWS
    if overflow <= 0:
        return 0
    oldest = (
        db.query(Review).filter(Review.is_live_stream.is_(True))
        .order_by(Review.id.asc()).limit(overflow).all()
    )
    old_ids = [r.id for r in oldest]
    if old_ids:
        db.query(AbsaGoldDataset).filter(AbsaGoldDataset.review_id.in_(old_ids)).delete(synchronize_session=False)
        for rev in oldest:
            db.delete(rev)
    return len(old_ids)


def _ingest_reviews(db: Session, items: list[dict[str, Any]], branch_by_code: dict[str, Branch]) -> tuple[int, int]:
    candidate_ids = [str(it.get("external_id", "")).strip()[:40] for it in items if it.get("external_id")]
    existing = (
        {r[0] for r in db.query(Review.review_code).filter(Review.review_code.in_(candidate_ids)).all()}
        if candidate_ids else set()
    )
    valid_items = [
        {**it, "external_id": str(it["external_id"]).strip()[:40]}
        for it in items
        if str(it.get("external_id") or "").strip()[:40] not in ("", *existing)
        and str(it.get("branch_code") or "").strip() in branch_by_code
        and str(it.get("text") or "").strip()
    ]
    if not valid_items:
        return 0, 0

    classified_list, absa_ms = classify_reviews_batch(db, valid_items)
    classified_by_id = {c["external_id"]: c for c in classified_list}
    inserted = 0

    for raw in valid_items:
        cls = classified_by_id.get(raw["external_id"])
        if not cls:
            continue
        branch = branch_by_code[str(raw["branch_code"]).strip()]
        review_date = str(raw.get("review_date") or "2026-12-15")[:20]
        month_key = str(raw.get("month_key") or review_date[:7])[:7]
        rev = Review(
            review_code=raw["external_id"], branch_id=branch.id,
            platform=str(raw.get("platform") or "yemeksepeti").strip().lower(),
            review_date=review_date, month_key=month_key,
            rating=max(1.0, min(5.0, float(raw.get("rating", 3.0)))),
            text=str(raw["text"]).strip(), severity_flag=cls["severity_flag"],
            mentioned_products_json=json.dumps(cls["mentioned_products"], ensure_ascii=False),
            data_origin="live_api", is_live_stream=True,
        )
        db.add(rev)
        db.flush()
        for asp in cls["aspects"]:
            db.add(ReviewAspect(
                review_id=rev.id, category=asp["category"], sentiment=asp["sentiment"],
                sub_issue=asp["sub_issue"], rationale_quote=asp["rationale_quote"],
                verified_by_analyst=False,
            ))
        inserted += 1

    _enforce_live_review_cap(db)
    return inserted, absa_ms


def _ingest_pos_metrics(
    db: Session, items: list[dict[str, Any]], branch_by_code: dict[str, Branch], month_key: str, now: datetime
) -> int:
    inserted = 0
    for it in items:
        branch = branch_by_code.get(str(it.get("branch_code") or "").strip())
        if not branch:
            continue
        vals = {
            "staff_count": max(1, int(it.get("staff_count", 12))),
            "daily_orders": max(1, int(it.get("daily_orders", 250))),
            "avg_prep_minutes": max(2.0, round(float(it.get("avg_prep_minutes", 12.0)), 1)),
            "courier_count": max(1, int(it.get("courier_count", 5))),
            "data_source": "erp_live",
            "is_live_stream": True,
        }
        existing = (
            db.query(BranchOperationalMetric)
            .filter(BranchOperationalMetric.branch_id == branch.id, BranchOperationalMetric.month_key == month_key)
            .first()
        )
        if existing:
            for k, v in vals.items():
                setattr(existing, k, v)
            existing.updated_at = now
        else:
            db.add(BranchOperationalMetric(branch_id=branch.id, month_key=month_key, **vals))
        inserted += 1
    return inserted


def poll_connector_once(db: Session, connector: DataSourceConnector) -> IngestionRunLog:
    """Fetch one batch from connector endpoint, process/classify it, persist, and log."""
    connector_id, source_type, now = connector.id, connector.source_type, utcnow()
    try:
        url = connector.endpoint_url.strip()
        is_reviews_source = source_type.startswith("reviews")
        if is_reviews_source:
            url = _with_query_param(url, "limit", str(max(1, int(connector.batch_size or 2))))

        payload = _fetch_json_sync(url, connector.api_key or "", timeout=10.0)
        items = payload.get("items")
        if not isinstance(items, list):
            raise RuntimeError("Kaynak yanıtında 'items' listesi bulunamadı.")

        scenario_used = str(payload.get("scenario") or "")
        branch_by_code = {b.code: b for b in db.query(Branch).filter(Branch.is_active.is_(True)).all()}

        if is_reviews_source:
            records_inserted, absa_ms = _ingest_reviews(db, items, branch_by_code)
            summary_msg = f"{records_inserted} canlı yorum Gemini ABSA ile sınıflandırılıp işlendi."
        elif source_type == "pos_kds":
            month_key = str(payload.get("month_key") or "2026-12")[:7]
            records_inserted = _ingest_pos_metrics(db, items, branch_by_code, month_key, now)
            absa_ms = 0
            summary_msg = f"{records_inserted} şube için {month_key} POS/KDS telemetrisi güncellendi."
        else:
            raise RuntimeError(f"Desteklenmeyen kaynak tipi: {source_type}")

        connector.last_synced_at = now
        connector.last_status = "ok"
        connector.last_error = ""
        connector.total_synced_count = int(connector.total_synced_count or 0) + records_inserted
        log_entry = IngestionRunLog(
            connector_id=connector_id, status="ok", records_fetched=len(items),
            records_inserted=records_inserted, absa_duration_ms=absa_ms,
            scenario_used=scenario_used, message=summary_msg,
        )
        db.add(log_entry)
        db.commit()
        db.refresh(log_entry)
        return log_entry
    except Exception as exc:
        db.rollback()
        err_msg = str(exc)[:400]
        fresh = db.query(DataSourceConnector).filter(DataSourceConnector.id == connector_id).first()
        if fresh:
            fresh.last_synced_at = now
            fresh.last_status = "error"
            fresh.last_error = err_msg
        log_entry = IngestionRunLog(
            connector_id=connector_id, status="error", records_fetched=0,
            records_inserted=0, absa_duration_ms=0, scenario_used="", message=err_msg,
        )
        db.add(log_entry)
        db.commit()
        db.refresh(log_entry)
        return log_entry


def _check_due_connectors_and_autopause() -> list[int]:
    """Auto-pause expired connectors (> AUTO_PAUSE_MINUTES) and return IDs due for polling."""
    now = utcnow()
    due_ids: list[int] = []
    with SessionLocal() as db:
        mutated = False
        for conn in db.query(DataSourceConnector).filter(DataSourceConnector.is_active.is_(True)).all():
            activated_at = _ensure_utc(conn.activated_at)
            if activated_at is not None and (now - activated_at) > timedelta(minutes=AUTO_PAUSE_MINUTES):
                conn.is_active = False
                conn.activated_at = None
                conn.last_status = "idle"
                db.add(IngestionRunLog(
                    connector_id=conn.id, status="skipped",
                    message=f"Kota koruması: {AUTO_PAUSE_MINUTES} dk kesintisiz çalışma sonrası akış otomatik duraklatıldı.",
                ))
                mutated = True
                continue
            last_sync = _ensure_utc(conn.last_synced_at)
            if last_sync is None or (now - last_sync).total_seconds() >= max(10, int(conn.poll_interval_sec or 20)):
                due_ids.append(conn.id)
        if mutated:
            db.commit()
    return due_ids


def _poll_connector_by_id(connector_id: int) -> None:
    with SessionLocal() as db:
        conn = db.query(DataSourceConnector).filter(DataSourceConnector.id == connector_id, DataSourceConnector.is_active.is_(True)).first()
        if conn:
            poll_connector_once(db, conn)


async def _worker_loop() -> None:
    while True:
        try:
            for cid in await asyncio.to_thread(_check_due_connectors_and_autopause):
                try:
                    await asyncio.to_thread(_poll_connector_by_id, cid)
                except Exception as exc:
                    logger.warning("Ingestion poll failed for connector %s: %s", cid, exc)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("Ingestion worker tick error: %s", exc)
        await asyncio.sleep(LOOP_TICK_SEC)


async def start_ingestion_worker() -> None:
    """Initialize defaults and start the background periodic ingestion loop."""
    global _worker_task
    with SessionLocal() as db:
        ensure_default_workspace_and_connectors(db)
    if _worker_task is None or _worker_task.done():
        _worker_task = asyncio.create_task(_worker_loop())


async def stop_ingestion_worker() -> None:
    """Gracefully stop the background periodic ingestion loop."""
    global _worker_task
    if _worker_task is not None and not _worker_task.done():
        _worker_task.cancel()
        try:
            await _worker_task
        except asyncio.CancelledError:
            pass
    _worker_task = None
