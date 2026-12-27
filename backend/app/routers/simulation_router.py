from fastapi import APIRouter, Body, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.audit import log_audit
from app.auth import get_current_user, require_roles
from app.database import get_db
from app.models import SimulationRun, User
from app.schemas import SimulationEvaluateRequest, SimulationRequest
from app.simulation_engine import (
    ensure_initial_calibrations,
    evaluate_simulation_run,
    get_calibrations_overview,
    run_monte_carlo_simulation,
    serialize_simulation_run,
)

router = APIRouter(prefix="/api/simulation", tags=["simulation"])


@router.post("/run")
def run_simulation(
    payload: SimulationRequest,
    current_user: User = Depends(require_roles("group_manager", "analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    try:
        return run_monte_carlo_simulation(
            db,
            branch_id=payload.branch_id,
            category=payload.category,
            delta_staff=payload.delta_staff,
            delta_prep_minutes=payload.delta_prep_minutes,
            checklist_adoption_pct=payload.checklist_adoption_pct,
            target_rate_pct=payload.target_rate_pct,
            iterations=payload.iterations,
            save_run=payload.save_run,
            case_id=payload.case_id,
            user_id=current_user.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/history")
def list_simulation_history(
    branch_id: int | None = Query(None),
    category: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_initial_calibrations(db)
    q = db.query(SimulationRun).options(joinedload(SimulationRun.branch))
    if current_user.role == "branch_manager" and current_user.branch_id is not None:
        q = q.filter(SimulationRun.branch_id == current_user.branch_id)
    elif branch_id is not None:
        q = q.filter(SimulationRun.branch_id == branch_id)
    if category and category != "ALL":
        q = q.filter(SimulationRun.category == category)

    runs = q.order_by(SimulationRun.created_at.desc()).limit(limit).all()
    return {"items": [serialize_simulation_run(r) for r in runs]}


@router.get("/calibrations")
def list_calibrations(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_calibrations_overview(db)


@router.post("/{run_id}/evaluate")
def evaluate_simulation(
    run_id: int,
    payload: SimulationEvaluateRequest = Body(default_factory=SimulationEvaluateRequest),
    current_user: User = Depends(require_roles("group_manager", "analyst", "super_admin")),
    db: Session = Depends(get_db),
):
    try:
        result = evaluate_simulation_run(
            db,
            run_id=run_id,
            force_include_all_recent=payload.force_include_all_recent,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    run_data = result["run"]
    log_audit(
        db,
        category="actions",
        action="simulation_evaluated",
        summary=(
            f"Simülasyon #{run_id} ({run_data['branch_name']} · {run_data['category_label']}) "
            f"değerlendirildi: tahmin %{run_data['expected_rate_pct']} → gerçekleşen %{run_data['actual_rate_pct']} "
            f"({run_data['verdict_label']}, doğruluk %{run_data['accuracy_score_pct']})."
        ),
        actor=current_user,
        target_label=f"SIM-{run_id} · {run_data['branch_name']}",
        detail={
            "run_id": run_id,
            "sample_source": result["sample_source"],
            "outcome_verdict": run_data["outcome_verdict"],
            "calibration_delta": result["calibration_delta"],
        },
    )
    db.commit()
    return result
