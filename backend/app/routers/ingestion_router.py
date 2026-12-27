from __future__ import annotations

from datetime import datetime
import csv
import io
import json
import secrets
from typing import Any

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from app.absa_engine import ALLOWED_CATEGORIES, VALID_SENTIMENTS, classify_reviews_batch
from app.audit import log_audit
from app.auth import get_current_user, require_roles
from app.database import get_db
from app.ingestion_worker import (
    AUTO_PAUSE_MINUTES,
    MAX_LIVE_REVIEWS,
    ensure_default_workspace_and_connectors,
    test_connector_endpoint,
)
from app.models import (
    AbsaGoldDataset,
    Branch,
    BranchOperationalMetric,
    DataSourceConnector,
    IngestionRunLog,
    Review,
    ReviewAspect,
    User,
    utcnow,
)
from app.routers.mock_provider_router import DEMO_SCENARIOS
from app.schemas import ConnectorUpdateRequest, DemoScenarioUpdateRequest

router = APIRouter(prefix="/api/ingestion", tags=["ingestion"])


class ConnectorTestRequest(BaseModel):
    endpoint_url: str | None = None
    api_key: str | None = None


def _iso(dt: datetime | None) -> str | None:
    return dt.isoformat() if dt else None


def _live_counts(db: Session) -> tuple[int, int]:
    reviews = db.query(Review).filter(Review.is_live_stream.is_(True)).count()
    metrics = db.query(BranchOperationalMetric).filter(BranchOperationalMetric.is_live_stream.is_(True)).count()
    return reviews, metrics


def _serialize_connector(c: DataSourceConnector) -> dict[str, Any]:
    return {
        "id": c.id,
        "name": c.name,
        "source_type": c.source_type,
        "endpoint_url": c.endpoint_url,
        "api_key": c.api_key,
        "poll_interval_sec": c.poll_interval_sec,
        "batch_size": c.batch_size,
        "is_active": c.is_active,
        "activated_at": _iso(c.activated_at),
        "last_synced_at": _iso(c.last_synced_at),
        "last_status": c.last_status,
        "last_error": c.last_error,
        "total_synced_count": c.total_synced_count,
        "updated_at": _iso(c.updated_at),
    }


@router.get("/status")
def get_ingestion_status(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ws = ensure_default_workspace_and_connectors(db)
    connectors = db.query(DataSourceConnector).all()
    active_count = sum(1 for c in connectors if c.is_active)
    sync_times = [c.last_synced_at for c in connectors if c.last_synced_at is not None]
    live_review_count, live_metric_count = _live_counts(db)
    return {
        "is_demo_mode": ws.is_demo_mode,
        "demo_scenario": ws.demo_scenario,
        "demo_target_branch_id": ws.demo_target_branch_id,
        "any_active": active_count > 0,
        "active_connectors": active_count,
        "live_review_count": live_review_count,
        "live_metric_count": live_metric_count,
        "max_live_reviews": MAX_LIVE_REVIEWS,
        "latest_sync_at": _iso(max(sync_times) if sync_times else None),
    }


@router.get("/connectors")
def list_connectors(
    _current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    ws = ensure_default_workspace_and_connectors(db)
    connectors = db.query(DataSourceConnector).order_by(DataSourceConnector.id.asc()).all()
    branches = db.query(Branch).filter(Branch.is_active.is_(True)).order_by(Branch.short_name.asc()).all()
    live_review_count, live_metric_count = _live_counts(db)
    return {
        "workspace": {
            "is_demo_mode": ws.is_demo_mode,
            "demo_scenario": ws.demo_scenario,
            "demo_target_branch_id": ws.demo_target_branch_id,
            "scenarios": DEMO_SCENARIOS,
        },
        "connectors": [_serialize_connector(c) for c in connectors],
        "live_review_count": live_review_count,
        "live_metric_count": live_metric_count,
        "max_live_reviews": MAX_LIVE_REVIEWS,
        "auto_pause_minutes": AUTO_PAUSE_MINUTES,
        "branches": [{"id": b.id, "short_name": b.short_name} for b in branches],
    }


@router.put("/connectors/{connector_id}")
def update_connector(
    connector_id: int,
    payload: ConnectorUpdateRequest,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    ensure_default_workspace_and_connectors(db)
    connector = db.query(DataSourceConnector).filter(DataSourceConnector.id == connector_id).first()
    if not connector:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Veri kaynağı bulunamadı.")

    changes: dict[str, Any] = {}
    if payload.endpoint_url is not None:
        cleaned_url = payload.endpoint_url.strip()
        if cleaned_url != connector.endpoint_url:
            changes["endpoint_url"] = cleaned_url
            connector.endpoint_url = cleaned_url
    if payload.api_key is not None:
        cleaned_key = payload.api_key.strip()
        if cleaned_key != connector.api_key:
            changes["api_key_updated"] = True
            connector.api_key = cleaned_key
    if payload.poll_interval_sec is not None and payload.poll_interval_sec != connector.poll_interval_sec:
        changes["poll_interval_sec"] = payload.poll_interval_sec
        connector.poll_interval_sec = payload.poll_interval_sec
    if payload.batch_size is not None and payload.batch_size != connector.batch_size:
        changes["batch_size"] = payload.batch_size
        connector.batch_size = payload.batch_size
    if payload.is_active is not None:
        if payload.is_active != connector.is_active:
            changes["is_active"] = payload.is_active
        connector.is_active = payload.is_active
        connector.activated_at = utcnow() if payload.is_active else None
        if payload.is_active:
            connector.last_error = ""

    state_label = "aktif edildi" if connector.is_active else "duraklatıldı"
    log_audit(
        db,
        category="data",
        action="connector_updated",
        summary=f"{connector.name} bağlantı ayarları güncellendi ({state_label}).",
        actor=current_user,
        target_label=connector.name,
        detail=changes,
    )
    db.commit()
    db.refresh(connector)
    return _serialize_connector(connector)


@router.post("/connectors/{connector_id}/test")
def test_connector(
    connector_id: int,
    payload: ConnectorTestRequest | None = Body(default=None),
    _current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    ensure_default_workspace_and_connectors(db)
    connector = db.query(DataSourceConnector).filter(DataSourceConnector.id == connector_id).first()
    if not connector:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Veri kaynağı bulunamadı.")

    target_url = (payload.endpoint_url if payload and payload.endpoint_url else connector.endpoint_url).strip()
    target_key = (payload.api_key if payload and payload.api_key is not None else connector.api_key).strip()
    return test_connector_endpoint(target_url, target_key)


@router.get("/logs")
def list_ingestion_logs(
    limit: int = Query(30, ge=1, le=200),
    _current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(IngestionRunLog)
        .options(joinedload(IngestionRunLog.connector))
        .order_by(IngestionRunLog.created_at.desc(), IngestionRunLog.id.desc())
        .limit(limit)
        .all()
    )
    return {
        "items": [
            {
                "id": r.id,
                "connector_id": r.connector_id,
                "connector_name": r.connector.name if r.connector else "",
                "source_type": r.connector.source_type if r.connector else "",
                "status": r.status,
                "records_fetched": r.records_fetched,
                "records_inserted": r.records_inserted,
                "absa_duration_ms": r.absa_duration_ms,
                "scenario_used": r.scenario_used,
                "message": r.message,
                "created_at": _iso(r.created_at),
            }
            for r in rows
        ]
    }


@router.put("/demo-scenario")
def update_demo_scenario(
    payload: DemoScenarioUpdateRequest,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    ws = ensure_default_workspace_and_connectors(db)
    if not ws.is_demo_mode:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo modu kapalı olduğu için senaryo değiştirilemez.")

    scenario = payload.demo_scenario.strip()
    if scenario not in DEMO_SCENARIOS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Geçersiz demo senaryosu: {scenario}")

    target_branch_name = ""
    if payload.demo_target_branch_id is not None:
        branch = db.query(Branch).filter(Branch.id == payload.demo_target_branch_id).first()
        if not branch:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hedef şube bulunamadı.")
        target_branch_name = branch.short_name

    ws.demo_scenario = scenario
    ws.demo_target_branch_id = payload.demo_target_branch_id
    scenario_label = DEMO_SCENARIOS[scenario]["label"]
    log_audit(
        db,
        category="data",
        action="demo_scenario_updated",
        summary=f"Demo akış senaryosu '{scenario_label}' olarak güncellendi"
        + (f" (Hedef: {target_branch_name})." if target_branch_name else "."),
        actor=current_user,
        target_label=scenario_label,
        detail={"demo_scenario": scenario, "demo_target_branch_id": payload.demo_target_branch_id},
    )
    db.commit()
    db.refresh(ws)
    return {
        "is_demo_mode": ws.is_demo_mode,
        "demo_scenario": ws.demo_scenario,
        "demo_target_branch_id": ws.demo_target_branch_id,
        "scenarios": DEMO_SCENARIOS,
    }


@router.post("/reset-live-stream")
def reset_live_stream(
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    ws = ensure_default_workspace_and_connectors(db)
    if not ws.is_demo_mode:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Demo modu kapalı olduğu için canlı akış sıfırlanamaz.")

    live_review_ids = [r[0] for r in db.query(Review.id).filter(Review.is_live_stream.is_(True)).all()]
    deleted_reviews = len(live_review_ids)
    if live_review_ids:
        db.query(AbsaGoldDataset).filter(AbsaGoldDataset.review_id.in_(live_review_ids)).delete(synchronize_session=False)
        db.query(ReviewAspect).filter(ReviewAspect.review_id.in_(live_review_ids)).delete(synchronize_session=False)
        db.query(Review).filter(Review.id.in_(live_review_ids)).delete(synchronize_session=False)

    deleted_metrics = (
        db.query(BranchOperationalMetric)
        .filter(BranchOperationalMetric.is_live_stream.is_(True))
        .delete(synchronize_session=False)
    )
    deleted_logs = db.query(IngestionRunLog).delete(synchronize_session=False)

    for conn in db.query(DataSourceConnector).all():
        conn.total_synced_count = 0
        conn.last_status = "idle"
        conn.last_error = ""
        conn.last_synced_at = None
        conn.activated_at = None
        conn.is_active = False

    log_audit(
        db,
        category="data",
        action="live_stream_reset",
        summary=(
            f"Canlı akış sıfırlandı ({deleted_reviews} canlı yorum ve "
            f"{deleted_metrics} canlı POS metriği temizlendi, temel veri korundu)."
        ),
        actor=current_user,
        target_label="Canlı Veri Akışı",
        detail={"deleted_reviews": deleted_reviews, "deleted_metrics": deleted_metrics, "deleted_logs": deleted_logs},
    )
    db.commit()
    return {
        "ok": True,
        "deleted_reviews": deleted_reviews,
        "deleted_metrics": deleted_metrics,
        "deleted_logs": deleted_logs,
    }


REVIEWS_CSV_TEMPLATE = (
    "branch_code,platform,review_date,rating,text,category,sentiment,sub_issue\n"
    "SUBE-01,yemeksepeti,2026-11-18,2,Patates soğuk geldi ve ekstra sos unutulmuştu.,Siparis_Dogrulugu_Eksik,negative,eksik sos\n"
    "SUBE-01,trendyol,2026-11-19,5,Hızlı ve sıcak teslim edildi teşekkürler.,Belirsiz,positive,\n"
)

METRICS_CSV_TEMPLATE = (
    "branch_code,month_key,staff_count,daily_orders,avg_prep_minutes\n"
    "SUBE-01,2026-11,14,340,13.5\n"
)


@router.get("/csv-template")
def download_csv_template(
    import_type: str = Query("reviews"),
    _current_user: User = Depends(require_roles("analyst", "super_admin")),
):
    """Return a clean UTF-8 CSV template for historical reviews or operational metrics import."""
    if import_type == "metrics":
        return PlainTextResponse(content=METRICS_CSV_TEMPLATE, media_type="text/csv; charset=utf-8")
    return PlainTextResponse(content=REVIEWS_CSV_TEMPLATE, media_type="text/csv; charset=utf-8")


@router.post("/import-csv")
async def import_csv_data(
    import_type: str = Form("reviews"),
    file: UploadFile = File(...),
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    """Import historical customer reviews or monthly POS metrics from a UTF-8 CSV file."""
    raw_bytes = await file.read()
    if len(raw_bytes) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="CSV dosyası en fazla 2 MB olabilir.")

    try:
        decoded = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = raw_bytes.decode("latin-1", errors="ignore")

    reader = csv.DictReader(io.StringIO(decoded))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV başlık satırı okunamadı.")

    branches = db.query(Branch).filter(Branch.is_active.is_(True)).all()
    if not branches:
        raise HTTPException(
            status_code=400,
            detail="Önce Organizasyon & Ekip bölümünden en az bir şube oluşturmalısınız.",
        )

    branch_lookup: dict[str, Branch] = {}
    for b in branches:
        branch_lookup[b.code.strip().lower()] = b
        branch_lookup[b.short_name.strip().lower()] = b
        branch_lookup[b.name.strip().lower()] = b

    imported = 0
    skipped = 0
    errors: list[str] = []

    if import_type == "metrics":
        for idx, row in enumerate(reader, start=2):
            key = (row.get("branch_code") or row.get("branch") or "").strip().lower()
            branch = branch_lookup.get(key) or (branches[0] if len(branches) == 1 else None)
            month_key = (row.get("month_key") or "").strip()[:7]
            if not branch or len(month_key) != 7:
                skipped += 1
                errors.append(f"Satır {idx}: Şube veya ay (YYYY-AA) bulunamadı.")
                continue
            try:
                staff = max(3, int(float(row.get("staff_count") or 12)))
                orders = max(10, int(float(row.get("daily_orders") or 250)))
                prep = max(3.0, round(float(row.get("avg_prep_minutes") or 13.0), 1))
            except ValueError:
                skipped += 1
                errors.append(f"Satır {idx}: Sayısal değer geçersiz.")
                continue

            existing = (
                db.query(BranchOperationalMetric)
                .filter(BranchOperationalMetric.branch_id == branch.id, BranchOperationalMetric.month_key == month_key)
                .first()
            )
            if existing:
                existing.staff_count = staff
                existing.daily_orders = orders
                existing.avg_prep_minutes = prep
                existing.data_source = "csv_import"
            else:
                db.add(
                    BranchOperationalMetric(
                        branch_id=branch.id,
                        month_key=month_key,
                        staff_count=staff,
                        daily_orders=orders,
                        avg_prep_minutes=prep,
                        courier_count=5,
                        data_source="csv_import",
                        is_live_stream=False,
                    )
                )
            imported += 1
    else:
        pending_ai: list[tuple[Branch, dict[str, Any]]] = []
        valid_cats = set(ALLOWED_CATEGORIES)
        for idx, row in enumerate(reader, start=2):
            if imported + len(pending_ai) >= 60:
                break
            text = (row.get("text") or "").strip()
            if not text:
                skipped += 1
                continue
            key = (row.get("branch_code") or row.get("branch") or "").strip().lower()
            branch = branch_lookup.get(key) or (branches[0] if len(branches) == 1 else None)
            if not branch:
                skipped += 1
                errors.append(f"Satır {idx}: Şube eşleşmedi ('{key}').")
                continue

            platform = (row.get("platform") or "yemeksepeti").strip().lower()
            if platform not in ("yemeksepeti", "trendyol", "migros"):
                platform = "yemeksepeti"
            rdate = (row.get("review_date") or "2026-11-15").strip()[:10]
            mkey = rdate[:7] if len(rdate) >= 7 else "2026-11"
            try:
                rating = max(1.0, min(5.0, float(row.get("rating") or 3.0)))
            except ValueError:
                rating = 3.0

            cat = (row.get("category") or "").strip()
            sent = (row.get("sentiment") or "").strip().lower()
            sub = (row.get("sub_issue") or "").strip()[:120]
            ext_id = f"CSV-{mkey.replace('-', '')}-{secrets.token_hex(3).upper()}"

            if cat in valid_cats and sent in VALID_SENTIMENTS:
                rev = Review(
                    review_code=ext_id,
                    branch_id=branch.id,
                    platform=platform,
                    review_date=rdate,
                    month_key=mkey,
                    rating=rating,
                    text=text,
                    severity_flag="high" if rating <= 1.5 else ("medium" if rating <= 3.0 else "low"),
                    mentioned_products_json="[]",
                    data_origin="csv_import",
                    is_live_stream=False,
                )
                db.add(rev)
                db.flush()
                db.add(
                    ReviewAspect(
                        review_id=rev.id,
                        category=cat,
                        sentiment=sent,
                        sub_issue=sub,
                        rationale_quote=text[:140],
                        verified_by_analyst=False,
                    )
                )
                imported += 1
            else:
                pending_ai.append(
                    (
                        branch,
                        {
                            "external_id": ext_id,
                            "branch_code": branch.code,
                            "platform": platform,
                            "review_date": rdate,
                            "month_key": mkey,
                            "rating": rating,
                            "text": text,
                        },
                    )
                )

        # Classify unlabeled CSV reviews via Gemini ABSA in compact batches of 5
        for start in range(0, len(pending_ai), 5):
            chunk = pending_ai[start : start + 5]
            raw_items = [item for _, item in chunk]
            try:
                classified, _ = classify_reviews_batch(db, raw_items)
                by_id = {c["external_id"]: c for c in classified}
                for branch, item in chunk:
                    cls = by_id.get(item["external_id"])
                    if not cls:
                        skipped += 1
                        continue
                    rev = Review(
                        review_code=item["external_id"],
                        branch_id=branch.id,
                        platform=item["platform"],
                        review_date=item["review_date"],
                        month_key=item["month_key"],
                        rating=item["rating"],
                        text=item["text"],
                        severity_flag=cls["severity_flag"],
                        mentioned_products_json=json.dumps(cls["mentioned_products"], ensure_ascii=False),
                        data_origin="csv_import",
                        is_live_stream=False,
                    )
                    db.add(rev)
                    db.flush()
                    for asp in cls["aspects"]:
                        db.add(
                            ReviewAspect(
                                review_id=rev.id,
                                category=asp["category"],
                                sentiment=asp["sentiment"],
                                sub_issue=asp["sub_issue"],
                                rationale_quote=asp["rationale_quote"],
                                verified_by_analyst=False,
                            )
                        )
                    imported += 1
            except Exception as exc:
                skipped += len(chunk)
                errors.append(f"ABSA sınıflandırma hatası: {str(exc)[:140]}")

    log_audit(
        db,
        category="data",
        action="csv_imported",
        summary=f"CSV ile {imported} {'operasyon kaydı' if import_type == 'metrics' else 'geçmiş yorum'} içe aktarıldı.",
        actor=current_user,
        target_label=file.filename or "csv",
        detail={"import_type": import_type, "imported": imported, "skipped": skipped},
    )
    db.commit()
    return {
        "ok": True,
        "import_type": import_type,
        "imported_count": imported,
        "skipped_count": skipped,
        "errors": errors[:5],
        "message": f"{imported} kayıt başarıyla içe aktarıldı" + (f" ({skipped} satır atlandı)." if skipped else "."),
    }
