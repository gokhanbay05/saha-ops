from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.analytics import CATEGORY_META, KELLEY_META, _review_has_neg_category
from app.audit import log_audit
from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import ActionCase, ActionStepLog, Branch, Review, SimulationRun, User
from app.schemas import CaseCreateRequest, StepActionRequest
from app.simulation_engine import evaluate_simulation_run, get_case_simulation_comparison

router = APIRouter(prefix="/api/cases", tags=["cases"])

ROLE_LABELS = {
    "group_manager": "Grup Müdürü",
    "branch_manager": "Şube Müdürü",
    "analyst": "Sistem Analisti",
}

STEP_DEFINITIONS = [
    {
        "step": 1,
        "title": "Planlandı & Şubeye İletildi",
        "owner": "Grup Müdürü",
        "description": "Kök neden teşhisi ve saha aksiyon planı Grup Müdürü tarafından oluşturularak şubeye atanır.",
    },
    {
        "step": 2,
        "title": "Saha Uygulaması",
        "owner": "Şube Müdürü",
        "description": "Şube müdürü aksiyon planını sahada uygular ve uygulama geri bildirimini gönderir.",
    },
    {
        "step": 3,
        "title": "Değerlendirme & Kapanış",
        "owner": "Grup Müdürü",
        "description": "Grup müdürü saha geri bildirimini ve etkiyi değerlendirir; yeterliyse kapatır, eksikse revizyonla şubeye geri gönderir.",
    },
]


def _serialize_case(c: ActionCase, db: Session | None = None) -> dict:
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
        "simulation": get_case_simulation_comparison(db, c) if db is not None else None,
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
        # Branch managers see cases assigned to their own branch from Step 2 (Field Execution) onward
        q = q.filter(ActionCase.branch_id == current_user.branch_id, ActionCase.current_step >= 2)
    elif branch_id is not None:
        q = q.filter(ActionCase.branch_id == branch_id)

    if status and status != "all":
        q = q.filter(ActionCase.status == status)

    cases = q.order_by(ActionCase.updated_at.desc()).all()
    return {
        "step_definitions": STEP_DEFINITIONS,
        "items": [_serialize_case(c, db) for c in cases],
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

    next_seq = (db.query(func.max(ActionCase.id)).scalar() or 0) + 1
    case_code = f"AKS-{datetime.now(timezone.utc).year}-{next_seq:03d}"

    linked_sim: SimulationRun | None = None
    if payload.simulation_run_id is not None:
        linked_sim = (
            db.query(SimulationRun).filter(SimulationRun.id == payload.simulation_run_id).first()
        )
        if not linked_sim:
            raise HTTPException(status_code=404, detail="Bağlanacak simülasyon kaydı bulunamadı.")
        if linked_sim.branch_id != branch.id:
            raise HTTPException(status_code=400, detail="Simülasyon kaydı farklı bir şubeye ait.")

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
        current_step=2,
        status="waiting_branch_feedback",
        created_by_id=current_user.id,
    )
    db.add(new_case)
    db.flush()

    if linked_sim is not None:
        linked_sim.case_id = new_case.id

    log = ActionStepLog(
        case_id=new_case.id,
        step_number=1,
        actor_user_id=current_user.id,
        action_type="created",
        note=payload.note.strip() or f"Aksiyon planı oluşturuldu ve {branch.short_name} Şube Müdürüne saha uygulaması için iletildi.",
    )
    db.add(log)
    log_audit(
        db,
        category="actions",
        action="case_created",
        summary=f"{new_case.case_code} aksiyon planı oluşturuldu ve {branch.short_name} şubesine iletildi: {new_case.title}",
        actor=current_user,
        target_label=f"{new_case.case_code} · {branch.short_name}",
    )
    db.commit()

    return _serialize_case(_get_case_or_404(db, new_case.id), db)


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
    if c.current_step != 3 or c.status != "waiting_manager_approval":
        raise HTTPException(
            status_code=400,
            detail="Kapanış onayı için önce şube müdürünün saha geri bildirimi göndermesi gerekir.",
        )

    if payload.action_plan and payload.action_plan.strip():
        c.action_plan = payload.action_plan.strip()
    if payload.target_rate_pct is not None:
        c.target_rate_pct = payload.target_rate_pct

    c.status = "closed"
    default_note = "Saha uygulaması ve etki değerlendirmesi onaylanarak aksiyon süreci kapatıldı."
    c.updated_at = datetime.now(timezone.utc)
    db.add(
        ActionStepLog(
            case_id=c.id,
            step_number=3,
            actor_user_id=current_user.id,
            action_type="closed",
            note=payload.note.strip() or default_note,
        )
    )
    log_audit(
        db,
        category="actions",
        action="case_closed",
        summary=f"{c.case_code} onaylandı ve kapatıldı. {payload.note.strip() or default_note}",
        actor=current_user,
        target_label=f"{c.case_code} · {c.branch.short_name if c.branch else ''}",
    )
    db.commit()

    # Auto-close linked simulation Bayesian learning loop when case is approved
    pending_sim = (
        db.query(SimulationRun)
        .filter(SimulationRun.case_id == c.id, SimulationRun.evaluation_status == "pending")
        .order_by(SimulationRun.created_at.desc())
        .first()
    )
    if pending_sim is not None:
        try:
            eval_res = evaluate_simulation_run(db, pending_sim.id, force_include_all_recent=True)
            run_d = eval_res["run"]
            log_audit(
                db,
                category="actions",
                action="simulation_evaluated",
                summary=(
                    f"{c.case_code} kapanışıyla Simülasyon #{pending_sim.id} otomatik değerlendirildi: "
                    f"tahmin %{run_d['expected_rate_pct']} → gerçekleşen %{run_d['actual_rate_pct']} ({run_d['verdict_label']})."
                ),
                actor=current_user,
                target_label=f"{c.case_code} · SIM-{pending_sim.id}",
                detail={"run_id": pending_sim.id, "sample_source": eval_res["sample_source"]},
            )
            db.commit()
        except Exception:
            db.rollback()

    return _serialize_case(_get_case_or_404(db, c.id), db)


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
    if c.current_step != 2 or c.status not in ("waiting_branch_feedback", "revision_requested"):
        raise HTTPException(status_code=400, detail="Bu süreç şu anda şube saha geri bildirimi beklemiyor.")
    if not payload.note or len(payload.note.strip()) < 5:
        raise HTTPException(status_code=400, detail="Lütfen sahada yapılan uygulamayı açıklayan bir geri bildirim notu girin.")

    c.current_step = 3
    c.status = "waiting_manager_approval"
    c.updated_at = datetime.now(timezone.utc)
    db.add(
        ActionStepLog(
            case_id=c.id,
            step_number=2,
            actor_user_id=current_user.id,
            action_type="branch_feedback",
            note=payload.note.strip(),
        )
    )
    log_audit(
        db,
        category="actions",
        action="case_feedback",
        summary=f"{c.case_code} için şube saha geri bildirimi gönderildi: {payload.note.strip()[:120]}",
        actor=current_user,
        target_label=f"{c.case_code} · {c.branch.short_name if c.branch else ''}",
    )
    db.commit()
    return _serialize_case(_get_case_or_404(db, c.id), db)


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
    if c.current_step != 3 or c.status != "waiting_manager_approval":
        raise HTTPException(status_code=400, detail="Revizyon yalnızca değerlendirme aşamasındaki süreçlerde istenebilir.")
    if not payload.note or len(payload.note.strip()) < 5:
        raise HTTPException(status_code=400, detail="Geri gönderme/revizyon gerekçesini mutlaka yazın.")

    if payload.action_plan and payload.action_plan.strip():
        c.action_plan = payload.action_plan.strip()
    if payload.target_rate_pct is not None:
        c.target_rate_pct = payload.target_rate_pct

    c.current_step = 2
    c.status = "revision_requested"
    c.updated_at = datetime.now(timezone.utc)
    db.add(
        ActionStepLog(
            case_id=c.id,
            step_number=3,
            actor_user_id=current_user.id,
            action_type="revision_requested",
            note=payload.note.strip(),
        )
    )
    log_audit(
        db,
        category="actions",
        action="case_revision",
        summary=f"{c.case_code} için revizyon istendi ve şubeye geri gönderildi: {payload.note.strip()[:120]}",
        actor=current_user,
        target_label=f"{c.case_code} · {c.branch.short_name if c.branch else ''}",
    )
    db.commit()
    return _serialize_case(_get_case_or_404(db, c.id), db)


@router.delete("/{case_id}")
def delete_case(
    case_id: int,
    current_user: User = Depends(require_roles("group_manager")),
    db: Session = Depends(get_db),
):
    c = _get_case_or_404(db, case_id)
    code, title = c.case_code, c.title
    bname = c.branch.short_name if c.branch else ""
    db.query(SimulationRun).filter(SimulationRun.case_id == c.id).update(
        {SimulationRun.case_id: None}
    )
    db.delete(c)
    log_audit(
        db,
        category="actions",
        action="case_deleted",
        summary=f"{code} aksiyon süreci silindi ({title}).",
        actor=current_user,
        target_label=f"{code} · {bname}",
    )
    db.commit()
    return {"deleted": True, "id": case_id}
