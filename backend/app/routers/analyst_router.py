from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.analytics import CATEGORY_META, OPERATIONAL_CATEGORIES, get_or_create_rules, month_label_tr
from app.auth import require_roles
from app.database import get_db
from app.models import Branch, BranchOperationalMetric, ReviewAspect, User
from app.schemas import AnalyticsRuleUpdate, AspectUpdate, OperationalMetricUpdate

router = APIRouter(prefix="/api/analyst", tags=["analyst"])


@router.get("/rules")
def get_rules(
    current_user: User = Depends(require_roles("analyst", "group_manager")),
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
    current_user: User = Depends(require_roles("analyst")),
    db: Session = Depends(get_db),
):
    rule = get_or_create_rules(db)
    rule.anomaly_delta_pp = payload.anomaly_delta_pp
    rule.chronic_threshold_pct = payload.chronic_threshold_pct
    rule.consistency_min_months = payload.consistency_min_months
    rule.single_channel_gap_pp = payload.single_channel_gap_pp
    rule.min_reviews_for_trend = payload.min_reviews_for_trend
    rule.updated_by_id = current_user.id
    rule.updated_at = datetime.now(timezone.utc)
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


@router.get("/operational-metrics")
def list_operational_metrics(
    branch_id: int | None = Query(None),
    current_user: User = Depends(require_roles("analyst", "group_manager")),
    db: Session = Depends(get_db),
):
    q = (
        db.query(BranchOperationalMetric)
        .options(joinedload(BranchOperationalMetric.branch))
        .order_by(BranchOperationalMetric.branch_id.asc(), BranchOperationalMetric.month_key.desc())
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
                "month_label": month_label_tr(m.month_key),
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
    current_user: User = Depends(require_roles("analyst")),
    db: Session = Depends(get_db),
):
    m = db.query(BranchOperationalMetric).filter(BranchOperationalMetric.id == metric_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Operasyonel metrik kaydı bulunamadı.")
    m.staff_count = payload.staff_count
    m.daily_orders = payload.daily_orders
    m.avg_prep_minutes = payload.avg_prep_minutes
    m.courier_count = payload.courier_count
    m.data_source = "analyst_updated"
    m.updated_at = datetime.now(timezone.utc)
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


@router.put("/aspects/{aspect_id}")
def update_aspect(
    aspect_id: int,
    payload: AspectUpdate,
    current_user: User = Depends(require_roles("analyst")),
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

    aspect.category = payload.category
    aspect.sentiment = payload.sentiment
    aspect.sub_issue = payload.sub_issue.strip()
    aspect.verified_by_analyst = payload.verified_by_analyst
    aspect.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(aspect)
    return {
        "id": aspect.id,
        "category": aspect.category,
        "category_label": CATEGORY_META.get(aspect.category, {}).get("label", aspect.category),
        "sentiment": aspect.sentiment,
        "sub_issue": aspect.sub_issue,
        "verified_by_analyst": aspect.verified_by_analyst,
    }
