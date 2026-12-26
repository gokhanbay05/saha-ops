import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.analytics import (
    CATEGORY_META,
    OPERATIONAL_CATEGORIES,
    PLATFORM_META,
    compute_branch_diagnosis,
    compute_issues_overview,
    compute_my_branch_overview,
)
from app.audit import log_audit
from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import Branch, BranchOperationalMetric, Review, ReviewAspect, User
from app.schemas import BranchProfileUpdate

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/issues-overview")
def issues_overview(
    category: str = Query("Siparis_Dogrulugu_Eksik"),
    platform: str = Query("all"),
    current_user: User = Depends(require_roles("group_manager", "analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    return compute_issues_overview(
        db,
        selected_category=category,
        platform_filter=platform,
        region_id=current_user.region_id,
    )


@router.get("/branch-diagnosis")
def branch_diagnosis(
    branch_id: int = Query(...),
    category: str = Query("Siparis_Dogrulugu_Eksik"),
    x_metric: str = Query("orders_per_staff"),
    current_user: User = Depends(require_roles("group_manager", "analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    try:
        return compute_branch_diagnosis(
            db, branch_id=branch_id, category=category, x_metric=x_metric
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/my-branch")
def my_branch_overview(
    current_user: User = Depends(require_roles("branch_manager")),
    db: Session = Depends(get_db),
):
    if not current_user.branch_id:
        raise HTTPException(status_code=400, detail="Kullanıcıya atanmış şube bulunamadı.")
    try:
        return compute_my_branch_overview(db, branch_id=current_user.branch_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.put("/my-branch/profile")
def update_my_branch_profile(
    payload: BranchProfileUpdate,
    current_user: User = Depends(require_roles("branch_manager")),
    db: Session = Depends(get_db),
):
    if not current_user.branch_id:
        raise HTTPException(status_code=400, detail="Kullanıcıya atanmış şube bulunamadı.")

    branch = db.query(Branch).filter(Branch.id == current_user.branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Şube bulunamadı.")

    if payload.branch_type and payload.branch_type.strip():
        branch.branch_type = payload.branch_type.strip()

    latest_metric = (
        db.query(BranchOperationalMetric)
        .filter(BranchOperationalMetric.branch_id == branch.id)
        .order_by(BranchOperationalMetric.month_key.desc())
        .first()
    )
    old_staff = latest_metric.staff_count if latest_metric else None
    if latest_metric:
        latest_metric.staff_count = payload.staff_count
        if payload.courier_count is not None:
            latest_metric.courier_count = payload.courier_count
        latest_metric.data_source = "branch_manager_updated"
        latest_metric.updated_at = datetime.now(timezone.utc)
    else:
        db.add(
            BranchOperationalMetric(
                branch_id=branch.id,
                month_key="2026-11",
                staff_count=payload.staff_count,
                daily_orders=330,
                avg_prep_minutes=14.0,
                courier_count=payload.courier_count or 5,
                data_source="branch_manager_updated",
            )
        )

    log_audit(
        db,
        category="data",
        action="staff_updated",
        summary=(
            f"{branch.short_name} şubesi vardiya çalışan sayısı {old_staff} → {payload.staff_count} olarak güncellendi."
            if old_staff is not None
            else f"{branch.short_name} şubesi vardiya çalışan sayısı {payload.staff_count} olarak kaydedildi."
        ),
        actor=current_user,
        target_label=branch.short_name,
        detail={"old_staff": old_staff, "new_staff": payload.staff_count},
    )

    db.commit()
    return compute_my_branch_overview(db, branch_id=branch.id)


@router.get("/filter-options")
def review_filter_options(
    branch_id: int | None = Query(None),
    category: str | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "branch_manager":
        branch_id = current_user.branch_id

    rev_q = db.query(Review)
    if branch_id is not None:
        rev_q = rev_q.filter(Review.branch_id == branch_id)

    review_ids = [r[0] for r in rev_q.with_entities(Review.id).all()]

    sub_counts: dict[str, int] = {}
    if review_ids:
        asp_q = db.query(ReviewAspect.sub_issue).filter(ReviewAspect.review_id.in_(review_ids))
        if category and category != "ALL":
            asp_q = asp_q.filter(ReviewAspect.category == category)
        for (si,) in asp_q.all():
            clean = (si or "").strip()
            if clean:
                sub_counts[clean] = sub_counts.get(clean, 0) + 1

    prod_counts: dict[str, int] = {}
    for (pjson,) in rev_q.with_entities(Review.mentioned_products_json).all():
        try:
            items = json.loads(pjson or "[]")
        except Exception:
            items = []
        for p in items:
            clean = str(p).strip()
            if clean:
                prod_counts[clean] = prod_counts.get(clean, 0) + 1

    return {
        "categories": [
            {"key": key, "label": CATEGORY_META[key]["label"], "short": CATEGORY_META[key]["short"]}
            for key in OPERATIONAL_CATEGORIES
        ],
        "sub_issues": [
            {"value": k, "count": v}
            for k, v in sorted(sub_counts.items(), key=lambda x: (-x[1], x[0]))
        ],
        "products": [
            {"value": k, "count": v}
            for k, v in sorted(prod_counts.items(), key=lambda x: (-x[1], x[0]))
        ],
        "platforms": [
            {"key": k, "label": v}
            for k, v in PLATFORM_META.items()
        ],
    }


@router.get("/reviews")
def list_reviews(
    branch_id: int | None = Query(None),
    category: str | None = Query(None),
    platform: str | None = Query(None),
    sentiment: str | None = Query("negative"),
    sub_issue: str | None = Query(None),
    product: str | None = Query(None),
    verified: str | None = Query(None),
    search: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Branch managers can strictly view only their own branch's reviews
    if current_user.role == "branch_manager":
        branch_id = current_user.branch_id

    q = db.query(Review).options(joinedload(Review.aspects), joinedload(Review.branch))

    if branch_id is not None:
        q = q.filter(Review.branch_id == branch_id)
    if platform and platform != "all":
        q = q.filter(Review.platform == platform)
    if search and search.strip():
        q = q.filter(Review.text.ilike(f"%{search.strip()}%"))
    if product and product.strip():
        q = q.filter(Review.mentioned_products_json.ilike(f"%{product.strip()}%"))

    aspect_filters = []
    if category and category != "ALL":
        aspect_filters.append(ReviewAspect.category == category)
    if sentiment and sentiment != "all":
        aspect_filters.append(ReviewAspect.sentiment == sentiment)
    if sub_issue and sub_issue.strip():
        aspect_filters.append(ReviewAspect.sub_issue == sub_issue.strip())
    if verified == "verified":
        aspect_filters.append(ReviewAspect.verified_by_analyst.is_(True))
    elif verified == "unverified":
        aspect_filters.append(ReviewAspect.verified_by_analyst.is_(False))

    if aspect_filters:
        subq = db.query(ReviewAspect.review_id).filter(*aspect_filters)
        q = q.filter(Review.id.in_(subq))

    total = q.count()
    items = (
        q.order_by(Review.review_date.desc(), Review.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    results = []
    for r in items:
        try:
            products = json.loads(r.mentioned_products_json or "[]")
        except Exception:
            products = []
        results.append({
            "id": r.id,
            "review_code": r.review_code,
            "branch_id": r.branch_id,
            "branch_name": r.branch.short_name if r.branch else "",
            "platform": r.platform,
            "platform_label": PLATFORM_META.get(r.platform, r.platform),
            "review_date": r.review_date,
            "rating": r.rating,
            "text": r.text,
            "severity_flag": r.severity_flag,
            "mentioned_products": products,
            "aspects": [
                {
                    "id": a.id,
                    "category": a.category,
                    "category_label": CATEGORY_META.get(a.category, {}).get("label", a.category),
                    "sentiment": a.sentiment,
                    "sub_issue": a.sub_issue,
                    "rationale_quote": a.rationale_quote,
                    "verified_by_analyst": a.verified_by_analyst,
                }
                for a in r.aspects
            ],
        })

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "items": results,
    }
