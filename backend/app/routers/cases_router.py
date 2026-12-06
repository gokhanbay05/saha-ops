from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.analytics import CATEGORY_META, KELLEY_META, _review_has_neg_category
from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import ActionCase, ActionStepLog, Branch, Review, User
from app.schemas import CaseCreateRequest, StepActionRequest

router = APIRouter(prefix="/api/cases", tags=["cases"])

ROLE_LABELS = {
    "group_manager": "Grup Müdürü",
    "branch_manager": "Şube Müdürü",
    "analyst": "Sistem Analisti",
}

STEP_DEFINITIONS = [
    {
        "step": 1,
        "title": "Sorun & Kök Neden Onayı",
        "owner": "Grup Müdürü",
        "description": "Veriye dayalı kök neden teşhisi incelenir ve yönetici tarafından onaylanır.",
    },
    {
        "step": 2,
        "title": "Aksiyon Planı & Şubeye Atama",
        "owner": "Grup Müdürü",
        "description": "Saha eylem planı netleştirilir, hedef oran belirlenir ve yönetici onayıyla şubeye iletilir.",
    },
    {
        "step": 3,
        "title": "Saha Uygulaması & Geri Bildirim",
        "owner": "Şube Müdürü → Grup Müdürü Onayı",
        "description": "Şube müdürü sahada uygular ve geri bildirim yazar; grup müdürü onaylar veya revizyonla geri gönderir.",
    },
    {
        "step": 4,
        "title": "Etki Kontrolü & Kapanış",
        "owner": "Grup Müdürü",
        "description": "Uygulama sonrası etki kontrol edilir; iyileşme yeterliyse kapatılır, yetersizse Adım 2'ye geri beslenir.",
    },
]


def _serialize_case(c: ActionCase) -> dict:
    return {
        "id": c.id,
        "case_code": c.case_code,
        "branch_id": c.branch_id,
        "branch_name": c.branch.short_name if c.branch else "",
        "branch_full_name": c.branch.name if c.branch else "",
        "category": c.category,
        "category_label": CATEGORY_META.get(c.category, {}).get("label", c.category),
        "title": c.title,
        "root_cause_type": c.root_cause_type,
        "root_cause_label": KELLEY_META.get(c.root_cause_type, {}).get("label", c.root_cause_type),
        "root_cause_summary": c.root_cause_summary,
        "action_plan": c.action_plan,
        "baseline_rate_pct": c.baseline_rate_pct,
        "target_rate_pct": c.target_rate_pct,
        "current_step": c.current_step,
        "status": c.status,
        "created_by_name": c.created_by.full_name if c.created_by else "",
        "created_at": c.created_at.isoformat() if c.created_at else None,
        "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        "step_definitions": STEP_DEFINITIONS,
        "logs": [
            {
                "id": log.id,
                "step_number": log.step_number,
                "action_type": log.action_type,
                "note": log.note,
                "actor_name": log.actor.full_name if log.actor else "",
                "actor_role": log.actor.role if log.actor else "",
                "actor_role_label": ROLE_LABELS.get(log.actor.role, log.actor.role) if log.actor else "",
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in c.logs
        ],
    }


def _get_case_or_404(db: Session, case_id: int) -> ActionCase:
    c = (
        db.query(ActionCase)
        .options(
            joinedload(ActionCase.branch),
            joinedload(ActionCase.created_by),
            joinedload(ActionCase.logs).joinedload(ActionStepLog.actor),
        )
        .filter(ActionCase.id == case_id)
        .first()
    )
    if not c:
        raise HTTPException(status_code=404, detail="Süreç kaydı bulunamadı.")
    return c


@router.get("")
def list_cases(
    branch_id: int | None = Query(None),
    status: str | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(ActionCase).options(
        joinedload(ActionCase.branch),
        joinedload(ActionCase.created_by),
        joinedload(ActionCase.logs).joinedload(ActionStepLog.actor),
    )

    if current_user.role == "branch_manager":
        # Branch managers only see cases assigned to their own branch that reached step 3+
        q = q.filter(ActionCase.branch_id == current_user.branch_id, ActionCase.current_step >= 3)
    elif branch_id is not None:
        q = q.filter(ActionCase.branch_id == branch_id)

    if status and status != "all":
        q = q.filter(ActionCase.status == status)

    cases = q.order_by(ActionCase.updated_at.desc()).all()
    return {
        "step_definitions": STEP_DEFINITIONS,
        "items": [_serialize_case(c) for c in cases],
    }


@router.post("", status_code=201)
def create_case(
    payload: CaseCreateRequest,
    current_user: User = Depends(require_roles("group_manager")),
    db: Session = Depends(get_db),
):
    branch = db.query(Branch).filter(Branch.id == payload.branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Şube bulunamadı.")

    # Compute current baseline rate from DB
    revs = (
        db.query(Review)
        .options(joinedload(Review.aspects))
        .filter(Review.branch_id == branch.id)
        .all()
    )
    neg_c = sum(1 for r in revs if _review_has_neg_category(r, payload.category))
    baseline = round((neg_c / len(revs)) * 100, 1) if revs else 0.0
    target = payload.target_rate_pct if payload.target_rate_pct is not None else max(5.0, round(baseline - 10.0, 1))

    existing_count = db.query(ActionCase).count()
    case_code = f"AKS-{datetime.now(timezone.utc).year}-{existing_count + 1:03d}"

    new_case = ActionCase(
        case_code=case_code,
        branch_id=branch.id,
        category=payload.category,
        title=payload.title.strip(),
        root_cause_type=payload.root_cause_type,
        root_cause_summary=payload.root_cause_summary.strip(),
        action_plan=payload.action_plan.strip(),
        baseline_rate_pct=baseline,
        target_rate_pct=target,
        current_step=1,
        status="waiting_manager_approval",
        created_by_id=current_user.id,
    )
    db.add(new_case)
    db.flush()

    log = ActionStepLog(
        case_id=new_case.id,
        step_number=1,
        actor_user_id=current_user.id,
        action_type="created",
        note=payload.note.strip() or f"{branch.short_name} şubesi için kök neden ve aksiyon süreci başlatıldı.",
    )
    db.add(log)
    db.commit()

    return _serialize_case(_get_case_or_404(db, new_case.id))


@router.post("/{case_id}/approve")
def approve_current_step(
    case_id: int,
    payload: StepActionRequest,
    current_user: User = Depends(require_roles("group_manager")),
    db: Session = Depends(get_db),
):
    c = _get_case_or_404(db, case_id)
    if c.status == "closed":
        raise HTTPException(status_code=400, detail="Bu süreç zaten kapatılmış.")

    if payload.action_plan and payload.action_plan.strip():
        c.action_plan = payload.action_plan.strip()
    if payload.target_rate_pct is not None:
        c.target_rate_pct = payload.target_rate_pct

    step = c.current_step
    if step == 1:
        c.current_step = 2
        c.status = "waiting_manager_approval"
        action_type = "approved"
        default_note = "Adım 1 (Sorun & Kök Neden) onaylandı. Aksiyon planı gözden geçirme adımına geçildi."
    elif step == 2:
        c.current_step = 3
        c.status = "waiting_branch_feedback"
        action_type = "approved"
        default_note = "Adım 2 (Aksiyon Planı) onaylandı ve şube müdürüne saha uygulaması için iletildi."
    elif step == 3:
        if c.status != "waiting_manager_approval":
            raise HTTPException(
                status_code=400,
                detail="Adım 3 onayı için önce şube müdürünün saha geri bildirimi göndermesi gerekir.",
            )
        c.current_step = 4
        c.status = "waiting_manager_approval"
        action_type = "approved"
        default_note = "Şube saha uygulaması ve kanıt notu onaylandı. Etki kontrolü adımına geçildi."
    elif step == 4:
        c.status = "closed"
        action_type = "closed"
        default_note = "Etki kontrolü onaylandı ve aksiyon süreci başarıyla kapatıldı."
    else:
        raise HTTPException(status_code=400, detail="Geçersiz süreç adımı.")

    c.updated_at = datetime.now(timezone.utc)
    db.add(
        ActionStepLog(
            case_id=c.id,
            step_number=step,
            actor_user_id=current_user.id,
            action_type=action_type,
            note=payload.note.strip() or default_note,
        )
    )
    db.commit()
    return _serialize_case(_get_case_or_404(db, c.id))


@router.post("/{case_id}/branch-feedback")
def submit_branch_feedback(
    case_id: int,
    payload: StepActionRequest,
    current_user: User = Depends(require_roles("branch_manager")),
    db: Session = Depends(get_db),
):
    c = _get_case_or_404(db, case_id)
    if c.branch_id != current_user.branch_id:
        raise HTTPException(status_code=403, detail="Yalnızca kendi şubenize ait süreçlere bildirim girebilirsiniz.")
    if c.current_step != 3 or c.status not in ("waiting_branch_feedback", "revision_requested"):
        raise HTTPException(status_code=400, detail="Bu süreç şu anda şube saha geri bildirimi beklemiyor.")
    if not payload.note or len(payload.note.strip()) < 5:
        raise HTTPException(status_code=400, detail="Lütfen sahada yapılan uygulamayı açıklayan bir geri bildirim notu girin.")

    c.status = "waiting_manager_approval"
    c.updated_at = datetime.now(timezone.utc)
    db.add(
        ActionStepLog(
            case_id=c.id,
            step_number=3,
            actor_user_id=current_user.id,
            action_type="branch_feedback",
            note=payload.note.strip(),
        )
    )
    db.commit()
    return _serialize_case(_get_case_or_404(db, c.id))


@router.post("/{case_id}/request-revision")
def request_revision(
    case_id: int,
    payload: StepActionRequest,
    current_user: User = Depends(require_roles("group_manager")),
    db: Session = Depends(get_db),
):
    c = _get_case_or_404(db, case_id)
    if c.status == "closed":
        raise HTTPException(status_code=400, detail="Kapatılmış süreçte revizyon istenemez.")
    if not payload.note or len(payload.note.strip()) < 5:
        raise HTTPException(status_code=400, detail="Geri gönderme/revizyon gerekçesini mutlaka yazın.")

    from_step = c.current_step
    if from_step == 3:
        # Send back to branch manager for field revision
        c.status = "revision_requested"
        action_type = "revision_requested"
    elif from_step == 4:
        # Closed-loop feedback: impact insufficient, return to Step 2 (Action Plan)
        c.current_step = 2
        c.status = "revision_requested"
        action_type = "reopened"
    elif from_step == 2:
        c.current_step = 1
        c.status = "revision_requested"
        action_type = "revision_requested"
    else:
        raise HTTPException(status_code=400, detail="Adım 1'de geri gönderilecek önceki adım yok.")

    c.updated_at = datetime.now(timezone.utc)
    db.add(
        ActionStepLog(
            case_id=c.id,
            step_number=from_step,
            actor_user_id=current_user.id,
            action_type=action_type,
            note=payload.note.strip(),
        )
    )
    db.commit()
    return _serialize_case(_get_case_or_404(db, c.id))


@router.delete("/{case_id}")
def delete_case(
    case_id: int,
    current_user: User = Depends(require_roles("group_manager")),
    db: Session = Depends(get_db),
):
    c = _get_case_or_404(db, case_id)
    db.delete(c)
    db.commit()
    return {"deleted": True, "id": case_id}
