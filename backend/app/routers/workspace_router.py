from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.audit import backfill_initial_audit_logs, log_audit
from app.auth import create_access_token, hash_password, require_roles
from app.database import SessionLocal, get_db
from app.ingestion_worker import ensure_default_workspace_and_connectors
from app.models import (
    AnalyticsRule,
    Branch,
    BranchOperationalMetric,
    DataSourceConnector,
    Region,
    Review,
    User,
    WorkspaceConfig,
    utcnow,
)
from app.schemas import WorkspaceBrandingUpdate, WorkspaceSetupRequest
from app.simulation_engine import ensure_initial_calibrations
from app.tenants import (
    DEMO_TENANT_ID,
    generate_tenant_id,
    is_email_registered_elsewhere,
    open_tenant_session,
    register_email,
    register_tenant,
)

router = APIRouter(prefix="/api/workspace", tags=["workspace"])

DEFAULT_ACCENT = "#171717"
DEFAULT_BACKDROP = "/wallpapers/default-backdrop.jpg"
DEFAULT_BACKDROP_POS = "50% 50%"

# Fresh tenants start with empty endpoint_url & api_key (no fake URLs or demo tokens)
PLATFORM_CONNECTOR_SPECS: dict[str, tuple[str, str, int, int]] = {
    "yemeksepeti": ("reviews_yemeksepeti", "Yemeksepeti Yorum API", 60, 5),
    "trendyol": ("reviews_trendyol", "Trendyol Yemek Yorum API", 60, 5),
    "migros": ("reviews_migros", "Migros Yemek Yorum API", 60, 5),
    "pos_kds": ("pos_kds", "POS / KDS Operasyon Telemetrisi", 300, 15),
}

CITY_COORDS: dict[str, tuple[float, float]] = {
    "İstanbul": (41.0082, 28.9784),
    "Ankara": (39.9208, 32.8541),
    "İzmir": (38.4237, 27.1428),
    "Bursa": (40.1885, 29.0610),
    "Antalya": (36.8969, 30.7133),
    "Adana": (37.0000, 35.3213),
    "Konya": (37.8746, 32.4932),
    "Gaziantep": (37.0662, 37.3833),
    "Kocaeli": (40.8533, 29.8815),
    "Mersin": (36.8121, 34.6415),
    "Kayseri": (38.7312, 35.4787),
    "Eskişehir": (39.7767, 30.5206),
    "Samsun": (41.2867, 36.3300),
    "Trabzon": (41.0027, 39.7168),
}


def _clean_hex(value: str) -> str:
    v = (value or "").strip()
    return v if re.fullmatch(r"#[0-9a-fA-F]{6}", v) else DEFAULT_ACCENT


def _clean_position(value: str) -> str:
    v = (value or "").strip()
    if re.fullmatch(r"\d{1,3}%\s+\d{1,3}%", v):
        return v
    return DEFAULT_BACKDROP_POS


def _slug_code(prefix: str, text: str, idx: int) -> str:
    ascii_only = re.sub(r"[^A-Za-z0-9]+", "", text.upper())[:8] or "SUBE"
    return f"{prefix}-{ascii_only}-{idx:02d}"


def _serialize_workspace(db: Session, ws: WorkspaceConfig) -> dict[str, Any]:
    return {
        "is_demo_mode": bool(ws.is_demo_mode),
        "brand_name": ws.brand_name or "saha",
        "logo_data_url": ws.logo_data_url or "",
        "accent_color": ws.accent_color or DEFAULT_ACCENT,
        "backdrop_url": ws.backdrop_url or DEFAULT_BACKDROP,
        "backdrop_position": getattr(ws, "backdrop_position", None) or DEFAULT_BACKDROP_POS,
        "branch_count": db.query(Branch).filter(Branch.is_active.is_(True)).count(),
        "review_count": db.query(Review).count(),
        "updated_at": ws.updated_at.isoformat() if ws.updated_at else None,
    }


@router.get("")
def get_workspace(db: Session = Depends(get_db)):
    """Workspace branding metadata for the active tenant (falls back to demo when logged out)."""
    ws = ensure_default_workspace_and_connectors(db)
    return _serialize_workspace(db, ws)


@router.put("/branding")
def update_workspace_branding(
    payload: WorkspaceBrandingUpdate,
    current_user: User = Depends(require_roles("super_admin")),
    db: Session = Depends(get_db),
):
    ws = ensure_default_workspace_and_connectors(db)
    ws.brand_name = payload.brand_name.strip()
    ws.logo_data_url = payload.logo_data_url.strip()
    ws.accent_color = _clean_hex(payload.accent_color)
    ws.backdrop_url = payload.backdrop_url.strip() or DEFAULT_BACKDROP
    ws.backdrop_position = _clean_position(payload.backdrop_position)
    ws.updated_at = utcnow()

    log_audit(
        db,
        category="organization",
        action="branding_updated",
        summary=f"Marka ve görünüm ayarları güncellendi ({ws.brand_name}).",
        actor=current_user,
        target_label=ws.brand_name,
        detail={"brand_name": ws.brand_name, "accent_color": ws.accent_color},
    )
    db.commit()
    db.refresh(ws)
    return _serialize_workspace(db, ws)


@router.post("/setup", status_code=status.HTTP_201_CREATED)
def setup_fresh_workspace(payload: WorkspaceSetupRequest):
    """
    Provision an isolated multi-tenant SQLite workspace for a new company without
    modifying the shared Demo environment or any other registered company.
    """
    admin_email = payload.admin_email.strip().lower()

    # Check global email uniqueness across registered tenants and the demo DB
    if is_email_registered_elsewhere(admin_email, ""):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu e-posta adresi zaten başka bir çalışma alanında kayıtlı.",
        )
    with SessionLocal() as demo_db:
        if demo_db.query(User).filter(User.email == admin_email).first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bu e-posta adresi demo hesaplarıyla çakışıyor. Farklı bir e-posta girin.",
            )

    brand_name = payload.brand_name.strip()
    accent_color = _clean_hex(payload.accent_color)
    backdrop_url = payload.backdrop_url.strip() or DEFAULT_BACKDROP
    backdrop_position = _clean_position(payload.backdrop_position)

    tenant_id = generate_tenant_id(brand_name)
    db = open_tenant_session(tenant_id)
    try:
        created_region: Region | None = None
        first_branch_id: int | None = None
        if payload.region_name.strip() or payload.branches:
            city = (payload.city or "İstanbul").strip() or "İstanbul"
            reg_name = payload.region_name.strip() or f"{city} Merkez Bölgesi"
            created_region = Region(name=reg_name, city=city)
            db.add(created_region)
            db.flush()

            base_lat, base_lng = CITY_COORDS.get(city, (39.9208, 32.8541))
            brand_prefix = re.sub(r"[^A-Za-z0-9]+", "", brand_name.upper())[:4] or "BRND"
            for idx, br in enumerate(payload.branches[:10], start=1):
                short = br.short_name.strip()
                if not short:
                    continue
                lat = round(br.lat, 5) if br.lat is not None else round(base_lat + (idx - 1) * 0.012, 5)
                lng = round(br.lng, 5) if br.lng is not None else round(base_lng + (idx - 1) * 0.015, 5)
                branch = Branch(
                    region_id=created_region.id,
                    code=_slug_code(brand_prefix, short, idx),
                    name=f"{brand_name} - {short}",
                    short_name=short,
                    district=(br.district or city).strip(),
                    address=(br.address or f"{br.district or city}, {city}").strip(),
                    branch_type="Şube",
                    lat=lat,
                    lng=lng,
                    is_active=True,
                )
                db.add(branch)
                db.flush()
                if first_branch_id is None:
                    first_branch_id = branch.id
                db.add(
                    BranchOperationalMetric(
                        branch_id=branch.id,
                        month_key="2026-11",
                        staff_count=br.staff_count,
                        daily_orders=0,
                        avg_prep_minutes=0.0,
                        courier_count=0,
                        data_source="setup_initial",
                        is_live_stream=False,
                    )
                )

        ws = WorkspaceConfig(
            id=1,
            is_demo_mode=False,
            brand_name=brand_name,
            logo_data_url=payload.logo_data_url.strip(),
            accent_color=accent_color,
            backdrop_url=backdrop_url,
            backdrop_position=backdrop_position,
            demo_scenario="normal",
            demo_target_branch_id=first_branch_id,
        )
        db.add(ws)
        db.add(AnalyticsRule())

        admin_user = User(
            email=admin_email,
            password_hash=hash_password(payload.admin_password),
            full_name=payload.admin_full_name.strip(),
            title="Sistem Yöneticisi",
            role="super_admin",
            region_id=created_region.id if created_region else None,
            branch_id=None,
            is_active=True,
        )
        db.add(admin_user)
        db.flush()

        # Only create connectors the customer actually selected, with empty URL & API key
        selected_platforms = [p for p in payload.platforms if p in PLATFORM_CONNECTOR_SPECS]
        for key in selected_platforms:
            src_type, label, interval, batch = PLATFORM_CONNECTOR_SPECS[key]
            db.add(
                DataSourceConnector(
                    name=label,
                    source_type=src_type,
                    endpoint_url="",
                    api_key="",
                    poll_interval_sec=interval,
                    batch_size=batch,
                    is_active=False,
                    last_status="idle",
                )
            )

        log_audit(
            db,
            category="organization",
            action="workspace_initialized",
            summary=f"{brand_name} çalışma alanı kuruldu ({len(payload.branches)} şube, {len(selected_platforms)} veri kaynağı).",
            actor=admin_user,
            target_label=brand_name,
        )
        db.commit()
        db.refresh(admin_user)
        db.refresh(ws)

        register_tenant(tenant_id, brand_name)
        register_email(admin_email, tenant_id)

        token = create_access_token(admin_user, tenant_id=tenant_id)
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": admin_user.id,
                "email": admin_user.email,
                "full_name": admin_user.full_name,
                "title": admin_user.title,
                "role": admin_user.role,
                "region_id": admin_user.region_id,
                "region_name": created_region.name if created_region else None,
                "branch_id": None,
                "branch_name": None,
            },
            "workspace": _serialize_workspace(db, ws),
        }
    finally:
        db.close()


@router.post("/restore-demo")
def restore_demo_workspace():
    """Reset ONLY the shared Demo database (never touches isolated customer tenants)."""
    backend_dir = str(Path(__file__).resolve().parent.parent.parent)
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)

    try:
        from seed import run_seed  # type: ignore

        run_seed(reset=True, pilot_only=False)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Demo ortamı geri yüklenemedi: {exc}",
        ) from exc

    db = open_tenant_session(DEMO_TENANT_ID)
    try:
        if not db.query(User).filter(User.email == "admin@qsr.local").first():
            db.add(
                User(
                    email="admin@qsr.local",
                    password_hash=hash_password("123456"),
                    full_name="Gökhan Bay",
                    title="Sistem Yöneticisi",
                    role="super_admin",
                    region_id=None,
                    branch_id=None,
                    is_active=True,
                )
            )
            db.commit()

        backfill_initial_audit_logs(db)
        ws = ensure_default_workspace_and_connectors(db)
        ws.is_demo_mode = True
        ws.brand_name = "saha"
        ws.logo_data_url = ""
        ws.accent_color = DEFAULT_ACCENT
        ws.backdrop_url = DEFAULT_BACKDROP
        ws.backdrop_position = DEFAULT_BACKDROP_POS
        ws.demo_scenario = "normal"
        db.commit()
        ensure_initial_calibrations(db)
        db.refresh(ws)
        return {"ok": True, "workspace": _serialize_workspace(db, ws)}
    finally:
        db.close()
