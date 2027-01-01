from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.ai_advisor import (
    generate_branch_recommendation,
    get_ai_status,
    get_cached_recommendation,
)
from app.ai_assistant import ask_read_only_assistant
from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import User
from app.rate_limit import rate_limit
from app.schemas import AiRecommendRequest, AssistantChatRequest

router = APIRouter(prefix="/api/ai", tags=["ai"])

_recommend_limit = rate_limit("ai_recommend", max_requests=8, window_sec=60)
_assistant_limit = rate_limit("ai_assistant", max_requests=15, window_sec=60)


@router.get("/status")
def ai_status(
    current_user: User = Depends(require_roles("group_manager", "analyst", "super_admin", "branch_manager")),
):
    return get_ai_status()


@router.get("/recommendation")
def get_recommendation(
    branch_id: int = Query(...),
    category: str = Query(...),
    current_user: User = Depends(require_roles("group_manager", "analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    cached = get_cached_recommendation(db, branch_id=branch_id, category=category)
    return {"recommendation_record": cached, "ai_status": get_ai_status()}


@router.post("/recommendation", dependencies=[Depends(_recommend_limit)])
def create_recommendation(
    payload: AiRecommendRequest,
    current_user: User = Depends(require_roles("group_manager", "analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    try:
        record = generate_branch_recommendation(
            db,
            branch_id=payload.branch_id,
            category=payload.category,
            user_id=current_user.id,
            force_refresh=payload.force_refresh,
            manager_focus=payload.manager_focus,
        )
        return {"recommendation_record": record, "ai_status": get_ai_status()}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/assistant", dependencies=[Depends(_assistant_limit)])
def chat_with_assistant(
    payload: AssistantChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Read-only, tenant-isolated & RBAC-scoped Owl assistant endpoint."""
    try:
        return ask_read_only_assistant(
            db,
            user=current_user,
            message=payload.message,
            history=[m.model_dump() for m in payload.history],
            active_tab=payload.active_tab,
            active_branch_id=payload.active_branch_id,
            active_category=payload.active_category,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
