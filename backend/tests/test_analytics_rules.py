"""Unit tests for Wilson 95% CI and Kelley 3-pillar root-cause attribution rules."""

from types import SimpleNamespace

from app.analytics import _compute_kelley_diagnosis, _wilson_ci_95
from app.models import AnalyticsRule


def _make_review(platform: str, month_key: str, category: str, negative: bool):
    aspect = SimpleNamespace(
        category=category,
        sentiment="negative" if negative else "positive",
    )
    return SimpleNamespace(platform=platform, month_key=month_key, aspects=[aspect])


def _default_rules() -> AnalyticsRule:
    return AnalyticsRule(
        anomaly_delta_pp=4.0,
        chronic_threshold_pct=25.0,
        consistency_min_months=2,
        single_channel_gap_pp=15.0,
        min_reviews_for_trend=5,
    )


def test_wilson_ci_empty_and_width_shrinks_with_sample_size():
    assert _wilson_ci_95(0, 0) == (None, None)

    small_lo, small_hi = _wilson_ci_95(3, 10)
    large_lo, large_hi = _wilson_ci_95(30, 100)
    assert small_lo is not None and small_hi is not None
    assert large_lo is not None and large_hi is not None
    assert 0.0 <= small_lo < small_hi <= 100.0
    assert (large_hi - large_lo) < (small_hi - small_lo)


def test_kelley_classifies_branch_internal_systemic_issue():
    branch = SimpleNamespace(id=1, short_name="Pilot A")
    category = "Siparis_Dogrulugu_Eksik"
    months = ["2026-08", "2026-09", "2026-10", "2026-11"]

    # High ~50% complaint rate across all 3 platforms & multiple consecutive months
    reviews = []
    for m in months:
        for plat in ("yemeksepeti", "trendyol", "migros"):
            reviews.append(_make_review(plat, m, category, negative=True))
            reviews.append(_make_review(plat, m, category, negative=False))

    # Region peers sit around ~20%, so branch delta is clearly >= +4.0p
    all_rates = {1: 50.0, 2: 20.0, 3: 18.0, 4: 22.0}
    result = _compute_kelley_diagnosis(branch, category, reviews, all_rates, months, _default_rules())

    assert result["status"] == "anomaly"
    assert result["kelley_type"] == "ic_sistemik"


def test_kelley_classifies_single_3p_platform_anomaly():
    branch = SimpleNamespace(id=1, short_name="Pilot B")
    category = "Teslimat_Hizi_Kurye"
    months = ["2026-08", "2026-09", "2026-10", "2026-11"]

    # Trendyol has 75% complaints (16 reviews) while Yemeksepeti & Migros have 0% (12 reviews each >= 10 guard)
    reviews = []
    for m in months:
        reviews.extend([
            _make_review("trendyol", m, category, negative=True),
            _make_review("trendyol", m, category, negative=True),
            _make_review("trendyol", m, category, negative=True),
            _make_review("trendyol", m, category, negative=False),
            _make_review("yemeksepeti", m, category, negative=False),
            _make_review("yemeksepeti", m, category, negative=False),
            _make_review("yemeksepeti", m, category, negative=False),
            _make_review("migros", m, category, negative=False),
            _make_review("migros", m, category, negative=False),
            _make_review("migros", m, category, negative=False),
        ])

    all_rates = {1: 30.0, 2: 18.0, 3: 15.0}
    result = _compute_kelley_diagnosis(branch, category, reviews, all_rates, months, _default_rules())

    assert result["kelley_type"] == "tekil_3p_kanal"


def test_kelley_classifies_central_supply_on_chronic_product_category():
    branch = SimpleNamespace(id=1, short_name="Pilot C")
    category = "Sicaklik_Tazelik_Paketleme"
    months = ["2026-08", "2026-09", "2026-10", "2026-11"]

    # ~33% across all platforms; region avg is also ~33% (chronic, delta < +4p)
    reviews = []
    for m in months:
        for plat in ("yemeksepeti", "trendyol", "migros"):
            reviews.append(_make_review(plat, m, category, negative=True))
            reviews.append(_make_review(plat, m, category, negative=False))
            reviews.append(_make_review(plat, m, category, negative=False))

    all_rates = {1: 33.3, 2: 34.0, 3: 32.0}
    result = _compute_kelley_diagnosis(branch, category, reviews, all_rates, months, _default_rules())

    assert result["status"] == "chronic_region"
    assert result["kelley_type"] == "merkez_tedarik"


def test_kelley_classifies_regional_process_on_chronic_ops_category():
    branch = SimpleNamespace(id=1, short_name="Pilot D")
    category = "Siparis_Dogrulugu_Eksik"
    months = ["2026-08", "2026-09", "2026-10", "2026-11"]

    reviews = []
    for m in months:
        for plat in ("yemeksepeti", "trendyol", "migros"):
            reviews.append(_make_review(plat, m, category, negative=True))
            reviews.append(_make_review(plat, m, category, negative=False))
            reviews.append(_make_review(plat, m, category, negative=False))

    all_rates = {1: 33.3, 2: 35.0, 3: 31.0}
    result = _compute_kelley_diagnosis(branch, category, reviews, all_rates, months, _default_rules())

    assert result["status"] == "chronic_region"
    assert result["kelley_type"] == "bolge_kronik_surec"


def test_kelley_classifies_normal_band_as_routine_monitoring():
    branch = SimpleNamespace(id=1, short_name="Pilot E")
    category = "Urun_Lezzet_Hijyen"
    months = ["2026-08", "2026-09", "2026-10", "2026-11"]

    reviews = [
        _make_review(plat, m, category, negative=False)
        for m in months
        for plat in ("yemeksepeti", "trendyol", "migros")
    ]
    all_rates = {1: 0.0, 2: 8.0, 3: 10.0}
    result = _compute_kelley_diagnosis(branch, category, reviews, all_rates, months, _default_rules())

    assert result["status"] == "normal"
    assert result["kelley_type"] == "gecici_izleme"
