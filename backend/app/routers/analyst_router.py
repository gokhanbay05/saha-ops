import json
import re
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.analytics import CATEGORY_META, OPERATIONAL_CATEGORIES, get_or_create_rules, month_label_tr
from app.audit import AUDIT_CATEGORY_LABELS, AUDIT_ROLE_LABELS, log_audit
from app.tenants import DEMO_TENANT_ID, is_email_registered_elsewhere, register_email
from app.auth import hash_password, require_roles
from app.database import get_db
from app.models import (
    AbsaGoldDataset,
    ActionCase,
    AnalyticsRuleLog,
    AuditLog,
    Branch,
    BranchOperationalMetric,
    Region,
    Review,
    ReviewAspect,
    User,
    WorkspaceConfig,
)
from app.schemas import (
    AnalyticsRuleUpdate,
    AspectCreateRequest,
    AspectUpdate,
    BranchCreateRequest,
    OperationalMetricUpdate,
    RegionCreateRequest,
    UserCreateRequest,
    UserReassignRequest,
)

router = APIRouter(prefix="/api/analyst", tags=["analyst"])

RULE_FIELD_LABELS = {
    "anomaly_delta_pp": "Anomali Eşiği (+puan)",
    "chronic_threshold_pct": "Kronik Eşiği (%)",
    "consistency_min_months": "Ardışık Ay",
    "single_channel_gap_pp": "Tekil Platform Farkı (+puan)",
    "min_reviews_for_trend": "Düşük Örneklem Eşiği (n)",
}

MONTH_FULL_TR = {
    "01": "Ocak",
    "02": "Şubat",
    "03": "Mart",
    "04": "Nisan",
    "05": "Mayıs",
    "06": "Haziran",
    "07": "Temmuz",
    "08": "Ağustos",
    "09": "Eylül",
    "10": "Ekim",
    "11": "Kasım",
    "12": "Aralık",
}


def full_month_label_tr(month_key: str) -> str:
    parts = (month_key or "").split("-")
    if len(parts) == 2 and parts[1] in MONTH_FULL_TR:
        return f"{MONTH_FULL_TR[parts[1]]} {parts[0]}"
    return month_label_tr(month_key)


TITLE_MAP = {
    "branch_manager": "Şube Müdürü",
    "group_manager": "Grup Müdürü",
    "analyst": "Veri Analisti",
    "super_admin": "Sistem Yöneticisi",
}


@router.get("/rules")
def get_rules(
    current_user: User = Depends(require_roles("analyst", "super_admin", "group_manager")),
    db: Session = Depends(get_db),
):
    rule = get_or_create_rules(db)
    return {
        "id": rule.id,
        "anomaly_delta_pp": rule.anomaly_delta_pp,
        "chronic_threshold_pct": rule.chronic_threshold_pct,
        "consistency_min_months": rule.consistency_min_months,
        "single_channel_gap_pp": rule.single_channel_gap_pp,
        "min_reviews_for_trend": rule.min_reviews_for_trend,
        "updated_at": rule.updated_at.isoformat() if rule.updated_at else None,
        "updated_by": rule.updated_by.full_name if rule.updated_by else "Sistem Varsayılanı",
    }


@router.put("/rules")
def update_rules(
    payload: AnalyticsRuleUpdate,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    rule = get_or_create_rules(db)
    diffs: dict[str, dict[str, float | int]] = {}
    for field in RULE_FIELD_LABELS:
        old_v = getattr(rule, field)
        new_v = getattr(payload, field)
        if old_v != new_v:
            diffs[field] = {"old": old_v, "new": new_v}
            setattr(rule, field, new_v)

    rule.updated_by_id = current_user.id
    rule.updated_at = datetime.now(timezone.utc)

    if diffs:
        db.add(
            AnalyticsRuleLog(
                actor_user_id=current_user.id,
                changes_json=json.dumps(diffs, ensure_ascii=False),
            )
        )
        parts = [f"{RULE_FIELD_LABELS[k]}: {v['old']} → {v['new']}" for k, v in diffs.items()]
        log_audit(
            db,
            category="rules",
            action="rules_updated",
            summary="Analiz eşikleri güncellendi: " + ", ".join(parts),
            actor=current_user,
            target_label="Kural & Eşikler",
            detail=diffs,
        )

    db.commit()
    db.refresh(rule)
    return {
        "id": rule.id,
        "anomaly_delta_pp": rule.anomaly_delta_pp,
        "chronic_threshold_pct": rule.chronic_threshold_pct,
        "consistency_min_months": rule.consistency_min_months,
        "single_channel_gap_pp": rule.single_channel_gap_pp,
        "min_reviews_for_trend": rule.min_reviews_for_trend,
        "updated_at": rule.updated_at.isoformat() if rule.updated_at else None,
        "updated_by": current_user.full_name,
    }


@router.get("/rule-logs")
def list_rule_logs(
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    logs = (
        db.query(AnalyticsRuleLog)
        .options(joinedload(AnalyticsRuleLog.actor))
        .order_by(AnalyticsRuleLog.created_at.desc())
        .limit(20)
        .all()
    )
    items = []
    for lg in logs:
        try:
            raw = json.loads(lg.changes_json or "{}")
        except ValueError:
            raw = {}
        changes = [
            {
                "field": k,
                "label": RULE_FIELD_LABELS.get(k, k),
                "old": v.get("old"),
                "new": v.get("new"),
            }
            for k, v in raw.items()
        ]
        items.append(
            {
                "id": lg.id,
                "actor_name": lg.actor.full_name if lg.actor else "Sistem",
                "actor_title": lg.actor.title if lg.actor else "",
                "changes": changes,
                "created_at": lg.created_at.isoformat() if lg.created_at else None,
            }
        )
    return {"items": items}


@router.get("/operational-metrics")
def list_operational_metrics(
    branch_id: int | None = Query(None),
    current_user: User = Depends(require_roles("analyst", "super_admin", "group_manager")),
    db: Session = Depends(get_db),
):
    q = (
        db.query(BranchOperationalMetric)
        .options(joinedload(BranchOperationalMetric.branch))
        .order_by(BranchOperationalMetric.month_key.desc(), BranchOperationalMetric.branch_id.asc())
    )
    if branch_id is not None:
        q = q.filter(BranchOperationalMetric.branch_id == branch_id)
    rows = q.all()
    branches = db.query(Branch).order_by(Branch.id.asc()).all()
    return {
        "branches": [{"id": b.id, "short_name": b.short_name, "name": b.name} for b in branches],
        "items": [
            {
                "id": m.id,
                "branch_id": m.branch_id,
                "branch_name": m.branch.short_name if m.branch else "",
                "month_key": m.month_key,
                "month_label": full_month_label_tr(m.month_key),
                "staff_count": m.staff_count,
                "daily_orders": m.daily_orders,
                "orders_per_staff": round(m.daily_orders / m.staff_count, 1) if m.staff_count else 0.0,
                "avg_prep_minutes": m.avg_prep_minutes,
                "courier_count": m.courier_count,
                "data_source": m.data_source,
            }
            for m in rows
        ],
    }


@router.put("/operational-metrics/{metric_id}")
def update_operational_metric(
    metric_id: int,
    payload: OperationalMetricUpdate,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    m = (
        db.query(BranchOperationalMetric)
        .options(joinedload(BranchOperationalMetric.branch))
        .filter(BranchOperationalMetric.id == metric_id)
        .first()
    )
    if not m:
        raise HTTPException(status_code=404, detail="Operasyonel metrik kaydı bulunamadı.")
    old_vals = (m.staff_count, m.daily_orders, m.avg_prep_minutes)
    m.staff_count = payload.staff_count
    m.daily_orders = payload.daily_orders
    m.avg_prep_minutes = payload.avg_prep_minutes
    m.courier_count = payload.courier_count
    m.data_source = "analyst_updated"
    m.updated_at = datetime.now(timezone.utc)
    bname = m.branch.short_name if m.branch else f"Şube #{m.branch_id}"
    log_audit(
        db,
        category="data",
        action="metric_updated",
        summary=(
            f"{bname} ({full_month_label_tr(m.month_key)}) verisi güncellendi: "
            f"Çalışan {old_vals[0]}→{m.staff_count}, Sipariş {old_vals[1]}→{m.daily_orders}, Hazırlık {old_vals[2]}→{m.avg_prep_minutes} dk."
        ),
        actor=current_user,
        target_label=f"{bname} · {full_month_label_tr(m.month_key)}",
    )
    db.commit()
    db.refresh(m)
    return {
        "id": m.id,
        "branch_id": m.branch_id,
        "month_key": m.month_key,
        "staff_count": m.staff_count,
        "daily_orders": m.daily_orders,
        "orders_per_staff": round(m.daily_orders / m.staff_count, 1) if m.staff_count else 0.0,
        "avg_prep_minutes": m.avg_prep_minutes,
        "courier_count": m.courier_count,
        "data_source": m.data_source,
    }


# =====================================================================
# Full Human-in-the-Loop ABSA Editor + Separate Gold Training Dataset
# =====================================================================
@router.put("/aspects/{aspect_id}")
def update_aspect(
    aspect_id: int,
    payload: AspectUpdate,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    valid_categories = set(OPERATIONAL_CATEGORIES) | {"Belirsiz"}
    if payload.category not in valid_categories:
        raise HTTPException(status_code=400, detail="Geçersiz kategori.")
    if payload.sentiment not in ("negative", "positive", "neutral"):
        raise HTTPException(status_code=400, detail="Geçersiz duygu değeri.")

    aspect = db.query(ReviewAspect).filter(ReviewAspect.id == aspect_id).first()
    if not aspect:
        raise HTTPException(status_code=404, detail="Yorum etiketi bulunamadı.")

    old_cat, old_sent = aspect.category, aspect.sentiment
    changed = (
        old_cat != payload.category
        or old_sent != payload.sentiment
        or (aspect.sub_issue or "") != payload.sub_issue.strip()
        or (payload.rationale_quote is not None and (aspect.rationale_quote or "") != payload.rationale_quote.strip())
    )

    aspect.category = payload.category
    aspect.sentiment = payload.sentiment
    aspect.sub_issue = payload.sub_issue.strip()
    if payload.rationale_quote is not None:
        aspect.rationale_quote = payload.rationale_quote.strip()
    aspect.verified_by_analyst = payload.verified_by_analyst
    now = datetime.now(timezone.utc)
    aspect.updated_at = now

    existing_gold = (
        db.query(AbsaGoldDataset)
        .filter(AbsaGoldDataset.aspect_id == aspect.id)
        .order_by(AbsaGoldDataset.id.desc())
        .first()
    )
    if existing_gold:
        existing_gold.action = "updated" if changed else existing_gold.action
        existing_gold.new_category = aspect.category
        existing_gold.new_sentiment = aspect.sentiment
        existing_gold.sub_issue = aspect.sub_issue
        existing_gold.rationale_quote = aspect.rationale_quote or ""
        existing_gold.verified_by_id = current_user.id
        existing_gold.created_at = now
    else:
        db.add(
            AbsaGoldDataset(
                review_id=aspect.review_id,
                aspect_id=aspect.id,
                action="updated" if changed else "verified",
                old_category=old_cat,
                new_category=aspect.category,
                old_sentiment=old_sent,
                new_sentiment=aspect.sentiment,
                sub_issue=aspect.sub_issue,
                rationale_quote=aspect.rationale_quote or "",
                verified_by_id=current_user.id,
            )
        )

    rev_obj = db.query(Review).filter(Review.id == aspect.review_id).first()
    rev_code = rev_obj.review_code if rev_obj else f"REV-{aspect.review_id}"
    cat_lbl = CATEGORY_META.get(aspect.category, {}).get("short", aspect.category)
    log_audit(
        db,
        category="absa",
        action="aspect_updated" if changed else "aspect_verified",
        summary=f"{rev_code} etiketi {'güncellendi ve doğrulandı' if changed else 'doğrulandı'}: {cat_lbl} · {aspect.sub_issue or aspect.sentiment}.",
        actor=current_user,
        target_label=rev_code,
    )

    db.commit()
    db.refresh(aspect)
    return {
        "id": aspect.id,
        "category": aspect.category,
        "category_label": CATEGORY_META.get(aspect.category, {}).get("label", aspect.category),
        "sentiment": aspect.sentiment,
        "sub_issue": aspect.sub_issue,
        "rationale_quote": aspect.rationale_quote,
        "verified_by_analyst": aspect.verified_by_analyst,
    }


@router.post("/aspects", status_code=201)
def create_aspect(
    payload: AspectCreateRequest,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    valid_categories = set(OPERATIONAL_CATEGORIES) | {"Belirsiz"}
    if payload.category not in valid_categories:
        raise HTTPException(status_code=400, detail="Geçersiz kategori.")
    if payload.sentiment not in ("negative", "positive", "neutral"):
        raise HTTPException(status_code=400, detail="Geçersiz duygu değeri.")

    review = db.query(Review).filter(Review.id == payload.review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Yorum bulunamadı.")

    asp = ReviewAspect(
        review_id=review.id,
        category=payload.category,
        sentiment=payload.sentiment,
        sub_issue=payload.sub_issue.strip(),
        rationale_quote=payload.rationale_quote.strip(),
        verified_by_analyst=True,
    )
    db.add(asp)
    db.flush()

    db.add(
        AbsaGoldDataset(
            review_id=review.id,
            aspect_id=asp.id,
            action="added",
            old_category="",
            new_category=asp.category,
            old_sentiment="",
            new_sentiment=asp.sentiment,
            sub_issue=asp.sub_issue,
            rationale_quote=asp.rationale_quote,
            verified_by_id=current_user.id,
        )
    )
    cat_lbl = CATEGORY_META.get(asp.category, {}).get("short", asp.category)
    log_audit(
        db,
        category="absa",
        action="aspect_added",
        summary=f"{review.review_code} yorumuna yeni etiket eklendi: {cat_lbl} · {asp.sub_issue or asp.sentiment}.",
        actor=current_user,
        target_label=review.review_code,
    )
    db.commit()
    db.refresh(asp)
    return {
        "id": asp.id,
        "category": asp.category,
        "category_label": CATEGORY_META.get(asp.category, {}).get("label", asp.category),
        "sentiment": asp.sentiment,
        "sub_issue": asp.sub_issue,
        "rationale_quote": asp.rationale_quote,
        "verified_by_analyst": asp.verified_by_analyst,
    }


@router.delete("/aspects/{aspect_id}")
def delete_aspect(
    aspect_id: int,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    aspect = db.query(ReviewAspect).filter(ReviewAspect.id == aspect_id).first()
    if not aspect:
        raise HTTPException(status_code=404, detail="Yorum etiketi bulunamadı.")

    existing_gold = (
        db.query(AbsaGoldDataset)
        .filter(AbsaGoldDataset.aspect_id == aspect.id)
        .order_by(AbsaGoldDataset.id.desc())
        .first()
    )
    if existing_gold:
        existing_gold.action = "deleted"
        existing_gold.new_category = ""
        existing_gold.new_sentiment = ""
        existing_gold.verified_by_id = current_user.id
        existing_gold.created_at = datetime.now(timezone.utc)
    else:
        db.add(
            AbsaGoldDataset(
                review_id=aspect.review_id,
                aspect_id=aspect.id,
                action="deleted",
                old_category=aspect.category,
                new_category="",
                old_sentiment=aspect.sentiment,
                new_sentiment="",
                sub_issue=aspect.sub_issue or "",
                rationale_quote=aspect.rationale_quote or "",
                verified_by_id=current_user.id,
            )
        )
    rev_obj = db.query(Review).filter(Review.id == aspect.review_id).first()
    rev_code = rev_obj.review_code if rev_obj else f"REV-{aspect.review_id}"
    log_audit(
        db,
        category="absa",
        action="aspect_deleted",
        summary=f"{rev_code} yorumundan etiket silindi ({aspect.sub_issue or aspect.category}).",
        actor=current_user,
        target_label=rev_code,
    )
    db.delete(aspect)
    db.commit()
    return {"deleted": True, "id": aspect_id}


# =====================================================================
# Overview + Super Admin Organizational Lifecycle (Regions, Branches, Team)
# =====================================================================
@router.get("/admin-overview")
def admin_overview(
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    regions = db.query(Region).order_by(Region.id.asc()).all()
    branches = db.query(Branch).options(joinedload(Branch.region)).order_by(Branch.id.asc()).all()
    users = (
        db.query(User)
        .options(joinedload(User.branch), joinedload(User.region))
        .order_by(User.id.asc())
        .all()
    )

    total_reviews = db.query(Review).count()
    total_aspects = db.query(ReviewAspect).count()
    verified_aspects = db.query(ReviewAspect).filter(ReviewAspect.verified_by_analyst.is_(True)).count()
    gold_records = (
        db.query(AbsaGoldDataset)
        .filter(AbsaGoldDataset.action != "deleted")
        .count()
    )
    open_cases = db.query(ActionCase).filter(ActionCase.status != "closed").count()

    active_bm_by_branch = {
        u.branch_id: u for u in users if u.role == "branch_manager" and u.is_active and u.branch_id
    }
    active_gm_by_region = {
        u.region_id: u for u in users if u.role == "group_manager" and u.is_active and u.region_id
    }

    review_counts: dict[int, int] = {}
    for b in branches:
        review_counts[b.id] = db.query(Review).filter(Review.branch_id == b.id).count()

    return {
        "can_manage_org": True,
        "can_manage_privileged_roles": current_user.role == "super_admin",
        "quality": {
            "total_branches": len(branches),
            "active_branches": sum(1 for b in branches if b.is_active),
            "total_reviews": total_reviews,
            "open_cases": open_cases,
            "active_users": sum(1 for u in users if u.is_active),
            "total_aspects": total_aspects,
            "verified_aspects": verified_aspects,
            "gold_records": gold_records,
            "verified_pct": round((verified_aspects / total_aspects) * 100, 1) if total_aspects else 0.0,
        },
        "regions": [
            {
                "id": reg.id,
                "name": reg.name,
                "city": reg.city,
                "branch_count": sum(1 for b in branches if b.region_id == reg.id and b.is_active),
                "group_manager_id": active_gm_by_region[reg.id].id if reg.id in active_gm_by_region else None,
                "group_manager_name": active_gm_by_region[reg.id].full_name if reg.id in active_gm_by_region else None,
            }
            for reg in regions
        ],
        "branches": [
            {
                "id": b.id,
                "code": b.code,
                "short_name": b.short_name,
                "name": b.name,
                "region_id": b.region_id,
                "region_name": b.region.name if b.region else "",
                "district": b.district,
                "address": b.address,
                "lat": b.lat,
                "lng": b.lng,
                "is_active": b.is_active,
                "review_count": review_counts.get(b.id, 0),
                "manager_id": active_bm_by_branch[b.id].id if b.id in active_bm_by_branch else None,
                "manager_name": active_bm_by_branch[b.id].full_name if b.id in active_bm_by_branch else None,
            }
            for b in branches
        ],
        "users": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "title": u.title,
                "role": u.role,
                "region_id": u.region_id,
                "region_name": u.region.name if u.region else None,
                "branch_id": u.branch_id,
                "branch_name": u.branch.short_name if u.branch else None,
                "is_active": u.is_active,
            }
            for u in users
        ],
    }


@router.post("/regions", status_code=201)
def create_region(
    payload: RegionCreateRequest,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    name = payload.name.strip()
    if db.query(Region).filter(Region.name == name).first():
        raise HTTPException(status_code=400, detail="Bu isimde bir bölge zaten kayıtlı.")
    region = Region(name=name, city=payload.city.strip() or "Ankara")
    db.add(region)
    db.flush()
    log_audit(
        db,
        category="organization",
        action="region_created",
        summary=f"Yeni bölge oluşturuldu: {region.name} ({region.city}).",
        actor=current_user,
        target_label=region.name,
    )
    db.commit()
    db.refresh(region)
    return {"id": region.id, "name": region.name, "city": region.city}


@router.post("/branches", status_code=201)
def create_branch(
    payload: BranchCreateRequest,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    region = (
        db.query(Region).filter(Region.id == payload.region_id).first()
        if payload.region_id
        else db.query(Region).order_by(Region.id.asc()).first()
    )
    if not region:
        raise HTTPException(status_code=400, detail="Geçerli bir bölge seçilmelidir.")

    ws = db.query(WorkspaceConfig).first()
    ws_brand = (ws.brand_name if ws and ws.brand_name else "").strip()
    short = payload.short_name.strip()
    full_name = f"{ws_brand} ({short})" if ws_brand and ws_brand.lower() != "saha" else short
    slug = re.sub(r"[^a-z0-9]+", "_", short.lower()).strip("_") or "sube"
    prefix = re.sub(r"[^A-Z0-9]", "", ws_brand.upper())[:4] or "SB"
    code = f"{prefix}-{slug[:18].upper()}-{db.query(Branch).count() + 1:02d}"

    if db.query(Branch).filter(Branch.name == full_name).first():
        raise HTTPException(status_code=400, detail="Bu isimde bir şube zaten kayıtlı.")

    branch = Branch(
        region_id=region.id,
        code=code,
        name=full_name,
        short_name=short,
        district=payload.district.strip() or "Merkez",
        address=payload.address.strip(),
        branch_type="Cadde",
        lat=payload.lat,
        lng=payload.lng,
        is_active=True,
    )
    db.add(branch)
    db.flush()

    latest_metric = (
        db.query(BranchOperationalMetric.month_key)
        .order_by(BranchOperationalMetric.month_key.desc())
        .first()
    )
    initial_month = (
        latest_metric[0] if latest_metric else datetime.now(timezone.utc).strftime("%Y-%m")
    )

    db.add(
        BranchOperationalMetric(
            branch_id=branch.id,
            month_key=initial_month,
            staff_count=payload.staff_count,
            daily_orders=payload.daily_orders,
            avg_prep_minutes=payload.avg_prep_minutes,
            courier_count=5,
            data_source="analyst_updated",
        )
    )
    log_audit(
        db,
        category="organization",
        action="branch_created",
        summary=f"Yeni şube eklendi: {branch.short_name} ({region.name} · {branch.district}).",
        actor=current_user,
        target_label=branch.short_name,
    )
    db.commit()
    db.refresh(branch)
    return {"id": branch.id, "short_name": branch.short_name, "is_active": branch.is_active}


@router.patch("/branches/{branch_id}/toggle")
def toggle_branch_active(
    branch_id: int,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Şube bulunamadı.")
    branch.is_active = not branch.is_active

    notice = ""
    if not branch.is_active:
        linked_bm = (
            db.query(User)
            .filter(User.branch_id == branch.id, User.role == "branch_manager", User.is_active.is_(True))
            .first()
        )
        if linked_bm:
            notice = (
                f"{branch.short_name} pasife alındı. Geçmiş veriler korundu; "
                f"şube müdürü {linked_bm.full_name} Kullanıcılar sekmesinden başka şubeye devredilebilir veya pasife alınabilir."
            )
    log_audit(
        db,
        category="organization",
        action="branch_toggled",
        summary=f"{branch.short_name} şubesi {'aktif hale getirildi' if branch.is_active else 'pasife alındı'}.",
        actor=current_user,
        target_label=branch.short_name,
    )
    db.commit()
    return {"id": branch.id, "is_active": branch.is_active, "notice": notice}


@router.post("/users", status_code=201)
def create_user(
    payload: UserCreateRequest,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    tenant_id = str(db.info.get("tenant_id", DEMO_TENANT_ID))
    if db.query(User).filter(User.email == email).first() or is_email_registered_elsewhere(email, tenant_id):
        raise HTTPException(status_code=400, detail="Bu e-posta adresi zaten kayıtlı.")

    if payload.role not in TITLE_MAP:
        raise HTTPException(status_code=400, detail="Geçersiz rol.")

    if current_user.role == "analyst" and payload.role in ("analyst", "super_admin"):
        raise HTTPException(
            status_code=403,
            detail="Veri Analisti yalnızca Şube Müdürü ve Grup Müdürü hesapları oluşturabilir.",
        )

    region_id: int | None = payload.region_id
    branch_id: int | None = None
    replaced_name: str | None = None

    if payload.role == "branch_manager":
        if not payload.branch_id:
            raise HTTPException(status_code=400, detail="Şube Müdürü için bağlı şube seçilmelidir.")
        branch = db.query(Branch).filter(Branch.id == payload.branch_id).first()
        if not branch:
            raise HTTPException(status_code=404, detail="Seçilen şube bulunamadı.")
        branch_id = branch.id
        region_id = branch.region_id

        existing_bm = (
            db.query(User)
            .filter(User.branch_id == branch.id, User.role == "branch_manager", User.is_active.is_(True))
            .first()
        )
        if existing_bm:
            if not payload.replace_existing:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "MANAGER_EXISTS",
                        "existing_name": existing_bm.full_name,
                        "message": (
                            f"{branch.short_name} şubesinin aktif müdürü {existing_bm.full_name}. "
                            "Devam ederseniz mevcut müdür pasife alınarak görev yeni müdüre devredilecektir."
                        ),
                    },
                )
            existing_bm.is_active = False
            replaced_name = existing_bm.full_name

    elif payload.role == "group_manager":
        region = (
            db.query(Region).filter(Region.id == payload.region_id).first()
            if payload.region_id
            else db.query(Region).order_by(Region.id.asc()).first()
        )
        if not region:
            raise HTTPException(status_code=400, detail="Grup Müdürü için geçerli bir bölge seçilmelidir.")
        region_id = region.id

        existing_gm = (
            db.query(User)
            .filter(User.region_id == region.id, User.role == "group_manager", User.is_active.is_(True))
            .first()
        )
        if existing_gm:
            if not payload.replace_existing:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "MANAGER_EXISTS",
                        "existing_name": existing_gm.full_name,
                        "message": (
                            f"{region.name} bölgesinin aktif Grup Müdürü {existing_gm.full_name}. "
                            "Devam ederseniz bölge yetkisi yeni Grup Müdürüne devredilecektir."
                        ),
                    },
                )
            existing_gm.is_active = False
            replaced_name = existing_gm.full_name
    else:
        region_id = None

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        title=TITLE_MAP[payload.role],
        role=payload.role,
        region_id=region_id,
        branch_id=branch_id,
        is_active=True,
    )
    db.add(user)
    db.flush()
    extra = f" (görev {replaced_name} üzerinden devralındı)" if replaced_name else ""
    log_audit(
        db,
        category="users",
        action="user_created",
        summary=f"Yeni {TITLE_MAP[user.role]} oluşturuldu: {user.full_name} ({user.email}){extra}.",
        actor=current_user,
        target_label=user.full_name,
    )
    db.commit()
    db.refresh(user)
    if tenant_id != DEMO_TENANT_ID:
        register_email(user.email, tenant_id)
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "replaced_name": replaced_name,
    }


@router.patch("/users/{user_id}/toggle")
def toggle_user_active(
    user_id: int,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Kendi hesabınızı pasife alamazsınız.")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")
    if current_user.role == "analyst" and user.role in ("analyst", "super_admin"):
        raise HTTPException(
            status_code=403,
            detail="Veri Analisti diğer Veri Analisti veya Sistem Yöneticisi hesaplarını değiştiremez.",
        )
    user.is_active = not user.is_active
    log_audit(
        db,
        category="users",
        action="user_toggled",
        summary=f"{user.full_name} ({TITLE_MAP.get(user.role, user.role)}) hesabı {'aktif hale getirildi' if user.is_active else 'pasife alındı'}.",
        actor=current_user,
        target_label=user.full_name,
    )
    db.commit()
    return {"id": user.id, "is_active": user.is_active}


@router.patch("/users/{user_id}/assign")
def reassign_user(
    user_id: int,
    payload: UserReassignRequest,
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")
    if current_user.role == "analyst" and user.role in ("analyst", "super_admin"):
        raise HTTPException(
            status_code=403,
            detail="Veri Analisti diğer Veri Analisti veya Sistem Yöneticisi hesaplarını devredemez.",
        )

    target_desc = ""
    replaced_name = None

    if user.role == "branch_manager" and payload.branch_id:
        branch = db.query(Branch).filter(Branch.id == payload.branch_id).first()
        if not branch:
            raise HTTPException(status_code=404, detail="Şube bulunamadı.")
        other = (
            db.query(User)
            .filter(
                User.branch_id == branch.id,
                User.role == "branch_manager",
                User.is_active.is_(True),
                User.id != user.id,
            )
            .first()
        )
        if other and payload.replace_existing:
            other.is_active = False
            replaced_name = other.full_name
        elif other:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "MANAGER_EXISTS",
                    "existing_name": other.full_name,
                    "message": (
                        f"{branch.short_name} şubesinin aktif müdürü {other.full_name}. "
                        "Devam ederseniz mevcut müdür pasife alınarak görev devredilecektir."
                    ),
                },
            )
        user.branch_id = branch.id
        user.region_id = branch.region_id
        user.is_active = True
        target_desc = f"{branch.short_name} şubesi"

    elif user.role == "group_manager" and payload.region_id:
        region = db.query(Region).filter(Region.id == payload.region_id).first()
        if not region:
            raise HTTPException(status_code=404, detail="Bölge bulunamadı.")
        other = (
            db.query(User)
            .filter(
                User.region_id == region.id,
                User.role == "group_manager",
                User.is_active.is_(True),
                User.id != user.id,
            )
            .first()
        )
        if other and payload.replace_existing:
            other.is_active = False
            replaced_name = other.full_name
        elif other:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "MANAGER_EXISTS",
                    "existing_name": other.full_name,
                    "message": (
                        f"{region.name} bölgesinin aktif Grup Müdürü {other.full_name}. "
                        "Devam ederseniz mevcut Grup Müdürü pasife alınarak yetki devredilecektir."
                    ),
                },
            )
        user.region_id = region.id
        user.is_active = True
        target_desc = region.name

    extra = f" ({replaced_name} pasife alındı)" if replaced_name else ""
    log_audit(
        db,
        category="users",
        action="user_reassigned",
        summary=f"{user.full_name} yeni görev yerine atandı: {target_desc}{extra}.",
        actor=current_user,
        target_label=user.full_name,
    )
    db.commit()
    return {"id": user.id, "branch_id": user.branch_id, "region_id": user.region_id, "is_active": user.is_active}


# =====================================================================
# Unified System Audit Log (İşlem Geçmişi)
# =====================================================================
@router.get("/audit-logs")
def list_audit_logs(
    category: str = Query("all"),
    actor_id: int | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=100),
    current_user: User = Depends(require_roles("analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog)
    if category and category != "all":
        q = q.filter(AuditLog.category == category)
    if actor_id is not None:
        q = q.filter(AuditLog.actor_id == actor_id)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            AuditLog.summary.ilike(like)
            | AuditLog.actor_name.ilike(like)
            | AuditLog.target_label.ilike(like)
        )

    total = q.count()
    rows = (
        q.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    actor_rows = (
        db.query(AuditLog.actor_id, AuditLog.actor_name, AuditLog.actor_role)
        .filter(AuditLog.actor_id.isnot(None))
        .distinct()
        .order_by(AuditLog.actor_name.asc())
        .all()
    )

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "categories": [
            {"key": k, "label": v}
            for k, v in AUDIT_CATEGORY_LABELS.items()
        ],
        "actors": [
            {
                "id": a_id,
                "name": a_name,
                "role": a_role,
                "role_label": AUDIT_ROLE_LABELS.get(a_role, a_role),
            }
            for a_id, a_name, a_role in actor_rows
        ],
        "items": [
            {
                "id": r.id,
                "category": r.category,
                "category_label": AUDIT_CATEGORY_LABELS.get(r.category, r.category),
                "action": r.action,
                "summary": r.summary,
                "target_label": r.target_label,
                "actor_id": r.actor_id,
                "actor_name": r.actor_name,
                "actor_role": r.actor_role,
                "actor_role_label": AUDIT_ROLE_LABELS.get(r.actor_role, r.actor_role),
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }
