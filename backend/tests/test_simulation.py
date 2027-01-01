"""Unit tests for Monte Carlo simulation levers, bounds, and calibration defaults."""

import pytest

from app.database import SessionLocal
from app.models import Branch
from app.simulation_engine import (
    classify_intervention_type,
    run_monte_carlo_simulation,
    serialize_calibration,
)


def test_classify_intervention_type_buckets():
    assert classify_intervention_type(2, 0.0, 0.0) == "staff_increase"
    assert classify_intervention_type(0, -1.5, 0.0) == "prep_reduction"
    assert classify_intervention_type(0, 0.0, 60.0) == "process_checklist"
    assert classify_intervention_type(1, -1.0, 50.0) == "combined"


def test_uncalibrated_prior_defaults():
    data = serialize_calibration(None, "Urun_Lezzet_Hijyen", "process_checklist")
    assert data["is_calibrated"] is False
    assert data["posterior_mean"] == 1.0
    assert data["sample_count"] == 0
    assert data["success_rate_pct"] is None


def test_monte_carlo_percentiles_are_ordered_and_levers_improve_rate():
    with SessionLocal() as db:
        branch = db.query(Branch).filter(Branch.is_active.is_(True)).order_by(Branch.id.asc()).first()
        assert branch is not None, "Demo database must contain at least one branch."

        res = run_monte_carlo_simulation(
            db,
            branch_id=branch.id,
            category="Siparis_Dogrulugu_Eksik",
            delta_staff=2,
            delta_prep_minutes=-1.5,
            checklist_adoption_pct=80.0,
            iterations=400,
            save_run=False,
        )

    assert res["p10_rate_pct"] <= res["p50_rate_pct"] <= res["p90_rate_pct"]
    assert res["expected_rate_pct"] < res["baseline"]["rate_pct"]
    assert res["expected_delta_pp"] < 0
    assert 0.0 <= res["target_hit_prob_pct"] <= 100.0


def test_monte_carlo_rejects_invalid_category():
    with SessionLocal() as db:
        with pytest.raises(ValueError):
            run_monte_carlo_simulation(
                db,
                branch_id=1,
                category="Invalid_Category",
                iterations=200,
                save_run=False,
            )
