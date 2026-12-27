from __future__ import annotations

import json
import math
import random
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session, joinedload

from app.analytics import CATEGORY_META, OPERATIONAL_CATEGORIES, _review_has_neg_category, compute_branch_diagnosis, month_label_tr
from app.models import ActionCase, Branch, Review, SimulationCalibration, SimulationRun

INTERVENTION_TYPE_LABELS: dict[str, str] = {
    "staff_increase": "Vardiya Personel Desteği", "prep_reduction": "Hazırlık Süresi İyileştirmesi",
    "process_checklist": "Operasyon & Kontrol Adımları", "combined": "Karma Saha Planı",
}
VERDICT_LABELS: dict[str, str] = {
    "exceeded": "Hedef Aşıldı", "on_target": "Hedef Tuttu", "partial": "Kısmi İyileşme", "missed": "Hedef Kaçtı",
}
CHECKLIST_MAX_PP: dict[str, float] = {
    "Siparis_Dogrulugu_Eksik": 11.5, "Sicaklik_Tazelik_Paketleme": 9.0, "Urun_Lezzet_Hijyen": 6.5,
    "Teslimat_Hizi_Kurye": 4.5, "Fiyat_Porsiyon_Deger": 4.5, "Platform_Destek_Iade": 4.5,
}
PREP_RELEVANCE_SCALE: dict[str, float] = {
    "Sicaklik_Tazelik_Paketleme": 1.00, "Teslimat_Hizi_Kurye": 0.95, "Siparis_Dogrulugu_Eksik": 0.65,
    "Urun_Lezzet_Hijyen": 0.55, "Fiyat_Porsiyon_Deger": 0.35, "Platform_Destek_Iade": 0.35,
}


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def classify_intervention_type(delta_staff: int, delta_prep_minutes: float, checklist_adoption_pct: float) -> str:
    """Classify active What-If levers into a canonical intervention bucket."""
    flags = (int(delta_staff) != 0, abs(float(delta_prep_minutes)) > 1e-6, float(checklist_adoption_pct) > 0.0)
    if sum(flags) >= 2:
        return "combined"
    return "staff_increase" if flags[0] else ("prep_reduction" if flags[1] else ("process_checklist" if flags[2] else "combined"))


def _build_histogram(draws: list[float], target_rate_pct: float, bins: int = 12) -> list[dict[str, Any]]:
    if not draws:
        return []
    lo, hi = draws[0], draws[-1]
    if hi - lo < 1.2:
        lo, hi = max(0.0, lo - 1.0), min(100.0, hi + 1.0)
    step, counts, total = (hi - lo) / bins, [0] * bins, len(draws)
    for val in draws:
        counts[min(bins - 1, max(0, int((val - lo) / step)))] += 1
    return [
        {"bin_label": f"%{lo + i * step:.0f}-{lo + (i + 1) * step:.0f}", "bin_center": round(lo + (i + 0.5) * step, 1),
         "count": cnt, "pct": round((cnt / total) * 100.0, 1), "meets_target": round(lo + (i + 0.5) * step, 1) <= target_rate_pct}
        for i, cnt in enumerate(counts)
    ]


def serialize_calibration(calib: SimulationCalibration | None, category: str, intervention_type: str) -> dict[str, Any]:
    """Serialize a Bayesian posterior row or uncalibrated prior defaults."""
    cat, itype = (calib.category, calib.intervention_type) if calib else (category, intervention_type)
    n, ok = (calib.sample_count, calib.success_count) if calib else (0, 0)
    return {
        "id": calib.id if calib else None, "category": cat, "category_label": CATEGORY_META.get(cat, {}).get("label", cat),
        "intervention_type": itype, "intervention_label": INTERVENTION_TYPE_LABELS.get(itype, itype),
        "prior_mean": round(calib.prior_mean, 3) if calib else 1.0, "prior_std": round(calib.prior_std, 3) if calib else 0.25,
        "posterior_mean": round(calib.posterior_mean, 3) if calib else 1.0, "posterior_std": round(calib.posterior_std, 3) if calib else 0.25,
        "sample_count": n, "success_count": ok, "success_rate_pct": round((ok / n) * 100.0, 1) if n > 0 else None,
        "avg_abs_error_pp": round(calib.avg_abs_error_pp, 2) if calib else 0.0,
        "confidence_score_pct": round(calib.confidence_score_pct, 1) if calib else 55.0,
        "is_calibrated": n > 0, "updated_at": calib.updated_at.isoformat() if (calib and calib.updated_at) else None,
    }


def _run_base_dict(run: SimulationRun) -> dict[str, Any]:
    return {
        "intervention_type": run.intervention_type,
        "intervention_label": INTERVENTION_TYPE_LABELS.get(run.intervention_type, run.intervention_type),
        "delta_staff": run.delta_staff, "delta_prep_minutes": run.delta_prep_minutes,
        "checklist_adoption_pct": run.checklist_adoption_pct, "baseline_rate_pct": run.baseline_rate_pct,
        "target_rate_pct": run.target_rate_pct, "expected_rate_pct": run.expected_rate_pct,
        "p10_rate_pct": run.p10_rate_pct, "p50_rate_pct": run.p50_rate_pct, "p90_rate_pct": run.p90_rate_pct,
        "expected_delta_pp": run.expected_delta_pp, "target_hit_prob_pct": run.target_hit_prob_pct,
        "confidence_score_pct": run.confidence_score_pct, "calibration_multiplier": run.calibration_multiplier,
        "evaluation_status": run.evaluation_status, "actual_rate_pct": run.actual_rate_pct,
        "actual_delta_pp": run.actual_delta_pp, "actual_sample_n": run.actual_sample_n,
        "prediction_error_pp": run.prediction_error_pp, "accuracy_score_pct": run.accuracy_score_pct,
        "outcome_verdict": run.outcome_verdict, "verdict_label": VERDICT_LABELS.get(run.outcome_verdict, ""),
        "evaluated_at": run.evaluated_at.isoformat() if run.evaluated_at else None,
    }


def serialize_simulation_run(run: SimulationRun) -> dict[str, Any]:
    try:
        histogram = json.loads(run.histogram_json or "[]")
    except (TypeError, ValueError):
        histogram = []
    return {
        "id": run.id, "branch_id": run.branch_id, "branch_name": run.branch.short_name if run.branch else "",
        "category": run.category, "category_label": CATEGORY_META.get(run.category, {}).get("label", run.category),
        "case_id": run.case_id, "baseline_staff": run.baseline_staff, "baseline_prep_minutes": run.baseline_prep_minutes,
        "iterations": run.iterations, "histogram": histogram,
        "created_at": run.created_at.isoformat() if run.created_at else None, **_run_base_dict(run),
    }


def ensure_initial_calibrations(db: Session) -> None:
    """Seed 3 verified Bayesian posteriors and 2 historical evaluated cycles once."""
    if db.query(SimulationCalibration).count() > 0:
        return
    now = datetime.now(timezone.utc)
    for cat, itype, pm, ps, n, ok, err, conf, days in [
        ("Siparis_Dogrulugu_Eksik", "combined", 0.94, 0.14, 3, 2, 2.8, 76.0, 6),
        ("Sicaklik_Tazelik_Paketleme", "prep_reduction", 1.06, 0.16, 2, 2, 2.1, 72.0, 9),
        ("Teslimat_Hizi_Kurye", "combined", 0.88, 0.17, 2, 1, 3.6, 68.0, 12),
    ]:
        db.add(SimulationCalibration(
            category=cat, intervention_type=itype, prior_mean=1.0, prior_std=0.25, posterior_mean=pm,
            posterior_std=ps, sample_count=n, success_count=ok, avg_abs_error_pp=err,
            confidence_score_pct=conf, updated_at=now - timedelta(days=days),
        ))
    if db.query(SimulationRun).count() == 0:
        branches = db.query(Branch).filter(Branch.is_active.is_(True)).order_by(Branch.id.asc()).limit(2).all()
        if branches:
            b1, b2 = branches[0], (branches[1] if len(branches) > 1 else branches[0])
            rng = random.Random(42)
            for spec in [
                (b1.id, "Siparis_Dogrulugu_Eksik", "combined", 38.6, 13, 15.4, 2, -1.5, 85.0, 29.0, 27.4, 22.1, 27.3, 32.7, -11.2, 66.4, 76.0, 0.94, 4.1, 29.2, -9.4, 24, 1.8, 92.8, "on_target", 6, 20),
                (b2.id, "Sicaklik_Tazelik_Paketleme", "prep_reduction", 30.5, 14, 16.8, 0, -3.0, 0.0, 24.0, 22.8, 17.9, 22.7, 27.8, -7.7, 62.5, 72.0, 1.06, 3.8, 21.1, -9.4, 19, -1.7, 93.2, "exceeded", 9, 24),
            ]:
                draws = sorted(_clamp(rng.gauss(spec[10], spec[18]), 5.0, 80.0) for _ in range(1000))
                db.add(SimulationRun(
                    branch_id=spec[0], category=spec[1], intervention_type=spec[2], baseline_rate_pct=spec[3],
                    baseline_staff=spec[4], baseline_prep_minutes=spec[5], delta_staff=spec[6], delta_prep_minutes=spec[7],
                    checklist_adoption_pct=spec[8], target_rate_pct=spec[9], iterations=1000, expected_rate_pct=spec[10],
                    p10_rate_pct=spec[11], p50_rate_pct=spec[12], p90_rate_pct=spec[13], expected_delta_pp=spec[14],
                    target_hit_prob_pct=spec[15], confidence_score_pct=spec[16], calibration_multiplier=spec[17],
                    histogram_json=json.dumps(_build_histogram(draws, spec[9])), evaluation_status="evaluated",
                    actual_rate_pct=spec[19], actual_delta_pp=spec[20], actual_sample_n=spec[21], prediction_error_pp=spec[22],
                    accuracy_score_pct=spec[23], outcome_verdict=spec[24],
                    evaluated_at=now - timedelta(days=spec[25]), created_at=now - timedelta(days=spec[26]),
                ))
    db.commit()


def run_monte_carlo_simulation(
    db: Session, *, branch_id: int, category: str, delta_staff: int = 0,
    delta_prep_minutes: float = 0.0, checklist_adoption_pct: float = 0.0,
    target_rate_pct: float | None = None, iterations: int = 1000,
    save_run: bool = False, case_id: int | None = None, user_id: int | None = None,
) -> dict[str, Any]:
    """Run calibrated Monte Carlo What-If simulation using regional OLS elasticities."""
    ensure_initial_calibrations(db)
    if category not in OPERATIONAL_CATEGORIES:
        raise ValueError("Geçersiz sorun kategorisi.")

    diag_ops = compute_branch_diagnosis(db, branch_id=branch_id, category=category, x_metric="orders_per_staff")
    diag_prep = compute_branch_diagnosis(db, branch_id=branch_id, category=category, x_metric="avg_prep_minutes")
    baseline_rate = float(diag_ops["diagnosis"]["rate_pct"])
    tel = diag_ops["operational_telemetry"]["branch"]
    staff_count = max(3, int(tel["staff_count"] or 12))
    daily_orders = max(20, int(tel["daily_orders"] or 250))
    ops_cur = float(tel["orders_per_staff"] or round(daily_orders / staff_count, 1))
    avg_prep = float(tel["avg_prep_minutes"] or 14.0)
    total_revs = max(15, int(diag_ops["branch"]["total_reviews"] or 50))

    proj_staff = max(3, staff_count + int(delta_staff))
    proj_ops = round(daily_orders / proj_staff, 2)
    proj_prep = round(_clamp(avg_prep + float(delta_prep_minutes), 5.0, 45.0), 1)

    # Bounded regional OLS slopes prevent small-n regression instability
    ops_slope = _clamp(float((diag_ops["cross_analysis"].get("branch_regression") or {}).get("slope", 0.75)), 0.35, 1.45)
    prep_slope = _clamp(float((diag_prep["cross_analysis"].get("branch_regression") or {}).get("slope", 1.8)), 0.9, 3.2) * PREP_RELEVANCE_SCALE.get(category, 0.55)
    staff_pp, prep_pp = ops_slope * (proj_ops - ops_cur), prep_slope * float(delta_prep_minutes)
    checklist_pp = -CHECKLIST_MAX_PP.get(category, 4.5) * ((float(checklist_adoption_pct) / 100.0) ** 0.82) if float(checklist_adoption_pct) > 0.0 else 0.0
    raw_total_pp = staff_pp + prep_pp + checklist_pp

    resolved_target = round(float(target_rate_pct), 1) if target_rate_pct is not None else round(_clamp(baseline_rate - 10.0, 3.0, max(3.0, baseline_rate - 1.0)), 1)
    itype = classify_intervention_type(delta_staff, delta_prep_minutes, checklist_adoption_pct)
    calib = db.query(SimulationCalibration).filter(
        SimulationCalibration.category == category, SimulationCalibration.intervention_type == itype
    ).first()
    post_mean = float(calib.posterior_mean) if calib else 1.0
    post_std = float(calib.posterior_std) if calib else 0.25
    conf_score = float(calib.confidence_score_pct) if calib else 55.0

    # Wilson-style volume uncertainty with 2.5 pp operational noise floor
    p = _clamp(baseline_rate / 100.0, 0.05, 0.95)
    sigma_noise = max(2.5, math.sqrt((p * (1.0 - p)) / max(20.0, min(float(total_revs), 220.0))) * 100.0)

    n_iter = max(200, min(int(iterations), 3000))
    rng = random.Random()
    draws = sorted(
        _clamp(baseline_rate + _clamp(rng.gauss(post_mean, post_std), 0.25, 1.85) * raw_total_pp + rng.gauss(0.0, sigma_noise), 1.0, 95.0)
        for _ in range(n_iter)
    )
    expected_rate = round(sum(draws) / n_iter, 1)
    p10, p50, p90 = round(draws[int(0.10 * (n_iter - 1))], 1), round(draws[int(0.50 * (n_iter - 1))], 1), round(draws[int(0.90 * (n_iter - 1))], 1)
    expected_delta = round(expected_rate - baseline_rate, 1)
    hit_prob = round((sum(1 for x in draws if x <= resolved_target) / n_iter) * 100.0, 1)
    histogram = _build_histogram(draws, resolved_target, bins=12)

    run_id = None
    if save_run:
        if case_id is not None:
            linked = db.query(ActionCase).filter(ActionCase.id == case_id).first()
            if not linked or linked.branch_id != branch_id:
                raise ValueError("Bağlanmak istenen aksiyon süreci bu şubeye ait değil.")
        run = SimulationRun(
            branch_id=branch_id, category=category, case_id=case_id, created_by_id=user_id,
            baseline_rate_pct=baseline_rate, baseline_staff=staff_count, baseline_prep_minutes=avg_prep,
            delta_staff=int(delta_staff), delta_prep_minutes=round(float(delta_prep_minutes), 2),
            checklist_adoption_pct=round(float(checklist_adoption_pct), 1), target_rate_pct=resolved_target,
            intervention_type=itype, iterations=n_iter, expected_rate_pct=expected_rate,
            p10_rate_pct=p10, p50_rate_pct=p50, p90_rate_pct=p90, expected_delta_pp=expected_delta,
            target_hit_prob_pct=hit_prob, confidence_score_pct=round(conf_score, 1),
            calibration_multiplier=round(post_mean, 3), histogram_json=json.dumps(histogram, ensure_ascii=False),
        )
        db.add(run); db.commit(); db.refresh(run)
        run_id = run.id

    return {
        "run_id": run_id, "branch_id": branch_id, "branch_name": diag_ops["branch"]["short_name"],
        "category": category, "category_label": CATEGORY_META[category]["label"],
        "intervention_type": itype, "intervention_label": INTERVENTION_TYPE_LABELS[itype],
        "inputs": {"delta_staff": int(delta_staff), "delta_prep_minutes": round(float(delta_prep_minutes), 2), "checklist_adoption_pct": round(float(checklist_adoption_pct), 1), "target_rate_pct": resolved_target, "iterations": n_iter},
        "baseline": {"rate_pct": baseline_rate, "staff_count": staff_count, "daily_orders": daily_orders, "orders_per_staff": ops_cur, "avg_prep_minutes": avg_prep, "projected_staff": proj_staff, "projected_orders_per_staff": proj_ops, "projected_prep_minutes": proj_prep},
        "expected_rate_pct": expected_rate, "p10_rate_pct": p10, "p50_rate_pct": p50, "p90_rate_pct": p90,
        "expected_delta_pp": expected_delta, "target_hit_prob_pct": hit_prob,
        "confidence_score_pct": round(conf_score, 1), "calibration_multiplier": round(post_mean, 3), "histogram": histogram,
        "effect_breakdown": {"staff_pp": round(staff_pp, 2), "prep_pp": round(prep_pp, 2), "checklist_pp": round(checklist_pp, 2), "raw_total_pp": round(raw_total_pp, 2), "calibrated_total_pp": round(raw_total_pp * post_mean, 2), "ops_slope_used": round(ops_slope, 3), "prep_slope_used": round(prep_slope, 3), "noise_std_pp": round(sigma_noise, 2)},
        "calibration_summary": serialize_calibration(calib, category, itype),
    }


def evaluate_simulation_run(db: Session, run_id: int, force_include_all_recent: bool = False) -> dict[str, Any]:
    """Compare prediction vs. actual reviews and run Normal-Normal conjugate Bayesian update."""
    ensure_initial_calibrations(db)
    run = db.query(SimulationRun).options(joinedload(SimulationRun.branch)).filter(SimulationRun.id == run_id).first()
    if not run:
        raise LookupError("Simülasyon kaydı bulunamadı.")
    if run.evaluation_status == "evaluated":
        raise ValueError("Bu simülasyon kaydı daha önce değerlendirilmiş ve kalibrasyona işlenmiş.")

    live_revs = db.query(Review).options(joinedload(Review.aspects)).filter(
        Review.branch_id == run.branch_id, Review.is_live_stream.is_(True)
    ).all()
    if len(live_revs) >= 3:
        sample_revs, sample_source = live_revs, "live_stream"
    elif force_include_all_recent:
        all_revs = db.query(Review).options(joinedload(Review.aspects)).filter(
            Review.branch_id == run.branch_id
        ).order_by(Review.month_key.desc(), Review.id.desc()).all()
        by_month: dict[str, list[Review]] = {}
        for rev in all_revs:
            by_month.setdefault(rev.month_key, []).append(rev)
        sample_revs = next((by_month[ym] for ym in sorted(by_month, reverse=True) if len(by_month[ym]) >= 3), all_revs)
        sample_source = "latest_month"
    else:
        raise ValueError(f"Canlı akışta bu şube için yalnızca {len(live_revs)} yorum var (en az 3 gerekli). Önce canlı veri akışını başlatın veya son ay verisiyle değerlendirin.")

    actual_n = len(sample_revs)
    if actual_n == 0:
        raise ValueError("Değerlendirme için şubede yeterli yorum bulunamadı.")

    actual_rate = round((sum(1 for r in sample_revs if _review_has_neg_category(r, run.category)) / actual_n) * 100.0, 1)
    actual_delta = round(actual_rate - run.baseline_rate_pct, 1)
    pred_error = round(actual_rate - run.expected_rate_pct, 1)
    accuracy = round(_clamp(100.0 - abs(pred_error) * 4.0, 0.0, 100.0), 1)
    if actual_rate <= run.p10_rate_pct or actual_rate <= run.target_rate_pct - 2.0:
        verdict = "exceeded"
    elif actual_rate <= run.target_rate_pct + 2.0:
        verdict = "on_target"
    else:
        verdict = "partial" if actual_delta <= -2.5 else "missed"

    calib = db.query(SimulationCalibration).filter(
        SimulationCalibration.category == run.category, SimulationCalibration.intervention_type == run.intervention_type
    ).first()
    if not calib:
        calib = SimulationCalibration(category=run.category, intervention_type=run.intervention_type)
        db.add(calib); db.flush()

    calib_before = serialize_calibration(calib, run.category, run.intervention_type)
    old_std, old_conf = float(calib.posterior_std), float(calib.confidence_score_pct)
    m_obs, sigma_obs = None, None
    if abs(run.expected_delta_pp) >= 1.5:
        raw_exp_delta = run.expected_delta_pp / max(0.25, float(run.calibration_multiplier))
        m_obs = round(_clamp(actual_delta / raw_exp_delta, 0.25, 1.85), 3)
        sigma_obs = round(max(0.14, 0.35 / math.sqrt(max(1.0, actual_n / 5.0))), 3)
        tau_prior, tau_obs = 1.0 / (max(0.07, old_std) ** 2), 1.0 / (sigma_obs ** 2)
        tau_post = tau_prior + tau_obs
        calib.posterior_mean = round((tau_prior * float(calib.posterior_mean) + tau_obs * m_obs) / tau_post, 4)
        calib.posterior_std = round(max(0.07, math.sqrt(1.0 / tau_post)), 4)

    old_n = calib.sample_count
    calib.sample_count = old_n + 1
    if verdict in ("exceeded", "on_target"):
        calib.success_count += 1
    calib.avg_abs_error_pp = round(((calib.avg_abs_error_pp * old_n) + abs(pred_error)) / calib.sample_count, 2)
    formula_conf = round(_clamp(52.0 + (1.0 - calib.posterior_std / 0.25) * 48.0, 52.0, 96.0), 1)
    calib.confidence_score_pct = max(formula_conf, round(min(96.0, old_conf + 0.5), 1)) if calib.posterior_std < old_std else formula_conf

    run.evaluation_status, run.actual_rate_pct, run.actual_delta_pp = "evaluated", actual_rate, actual_delta
    run.actual_sample_n, run.prediction_error_pp, run.accuracy_score_pct = actual_n, pred_error, accuracy
    run.outcome_verdict, run.evaluated_at = verdict, datetime.now(timezone.utc)
    db.commit(); db.refresh(run); db.refresh(calib)

    calib_after = serialize_calibration(calib, run.category, run.intervention_type)
    return {
        "run": serialize_simulation_run(run), "sample_source": sample_source,
        "observed_multiplier": m_obs, "observation_std": sigma_obs,
        "calibration_before": calib_before, "calibration_after": calib_after,
        "calibration_delta": {
            "posterior_mean_delta": round(calib_after["posterior_mean"] - calib_before["posterior_mean"], 3),
            "posterior_std_delta": round(calib_after["posterior_std"] - calib_before["posterior_std"], 3),
            "confidence_delta_pct": round(calib_after["confidence_score_pct"] - calib_before["confidence_score_pct"], 1),
        },
    }


def get_case_simulation_comparison(db: Session, case: ActionCase) -> dict[str, Any] | None:
    """Return linked simulation prediction, live-stream preview, monthly trend, and evaluated outcome."""
    run = db.query(SimulationRun).filter(SimulationRun.case_id == case.id).order_by(SimulationRun.created_at.desc()).first()
    if not run:
        return None
    all_revs = db.query(Review).options(joinedload(Review.aspects)).filter(Review.branch_id == case.branch_id).all()
    live_revs = [r for r in all_revs if r.is_live_stream]
    live_n = len(live_revs)
    live_rate = round((sum(1 for r in live_revs if _review_has_neg_category(r, run.category)) / live_n) * 100.0, 1) if live_n else None

    by_month: dict[str, list[Review]] = {}
    for rev in all_revs:
        by_month.setdefault(rev.month_key, []).append(rev)
    monthly_series = []
    for mk in sorted(by_month.keys()):
        bucket = by_month[mk]
        neg = sum(1 for r in bucket if _review_has_neg_category(r, run.category))
        monthly_series.append({
            "month": mk,
            "label": month_label_tr(mk),
            "rate_pct": round((neg / len(bucket)) * 100.0, 1) if bucket else 0.0,
            "total": len(bucket),
            "neg_count": neg,
            "is_live": any(r.is_live_stream for r in bucket),
        })

    return {
        "run_id": run.id, **_run_base_dict(run),
        "live_preview": {"sample_n": live_n, "rate_pct": live_rate, "delta_pp": round(live_rate - run.baseline_rate_pct, 1) if live_rate is not None else None, "ready_to_evaluate": live_n >= 3},
        "monthly_series": monthly_series,
    }


def get_calibrations_overview(db: Session) -> dict[str, Any]:
    """Return all Bayesian calibration states with global accuracy and confidence summary."""
    ensure_initial_calibrations(db)
    rows = db.query(SimulationCalibration).order_by(SimulationCalibration.sample_count.desc(), SimulationCalibration.updated_at.desc()).all()
    total_eval, total_ok = sum(c.sample_count for c in rows), sum(c.success_count for c in rows)
    return {
        "summary": {
            "total_calibrations": len(rows), "total_evaluated": total_eval, "total_success": total_ok,
            "overall_success_rate_pct": round((total_ok / total_eval) * 100.0, 1) if total_eval else 0.0,
            "avg_confidence_pct": round(sum(c.confidence_score_pct for c in rows) / len(rows), 1) if rows else 55.0,
            "avg_abs_error_pp": round(sum(c.avg_abs_error_pp * c.sample_count for c in rows) / total_eval, 2) if total_eval else 0.0,
        },
        "items": [serialize_calibration(c, c.category, c.intervention_type) for c in rows],
    }
