import json
import math
from collections import Counter, defaultdict
from typing import Any

from sqlalchemy.orm import Session, joinedload

from app.models import (
    ActionCase,
    AnalyticsRule,
    Branch,
    BranchOperationalMetric,
    Review,
    ReviewAspect,
)

OPERATIONAL_CATEGORIES = [
    "Siparis_Dogrulugu_Eksik",
    "Sicaklik_Tazelik_Paketleme",
    "Teslimat_Hizi_Kurye",
    "Urun_Lezzet_Hijyen",
    "Fiyat_Porsiyon_Deger",
    "Platform_Destek_Iade",
]

CATEGORY_META = {
    "Siparis_Dogrulugu_Eksik": {
        "label": "Sipariş Doğruluğu & Eksik Ürün",
        "short": "Sipariş / Eksik",
        "description": "Eksik ana ürün, unutulan sos/içecek, yanlış ürün ikamesi ve sipariş notlarının okunmaması.",
    },
    "Sicaklik_Tazelik_Paketleme": {
        "label": "Sıcaklık, Tazelik & Paketleme",
        "short": "Sıcaklık / Paket",
        "description": "Soğuk gelen ürünler, bayat/sert patates-ekmek, dökülen içecekler ve özensiz paketleme.",
    },
    "Teslimat_Hizi_Kurye": {
        "label": "Teslimat Hızı & Kurye",
        "short": "Hız / Kurye",
        "description": "Uzun teslimat süreleri, kurye gecikmeleri ve teslimat koordinasyon aksaklıkları.",
    },
    "Urun_Lezzet_Hijyen": {
        "label": "Ürün Lezzeti & Hijyen",
        "short": "Lezzet / Hijyen",
        "description": "Pişirme kalitesi, yanık/çiğ ürün, tat memnuniyetsizliği ve hijyen şikâyetleri.",
    },
    "Fiyat_Porsiyon_Deger": {
        "label": "Fiyat, Porsiyon & Değer",
        "short": "Fiyat / Porsiyon",
        "description": "Küçük porsiyon, ücretli ekstra ürün beklentisi ve fiyat/performans algısı.",
    },
    "Platform_Destek_Iade": {
        "label": "Platform, Destek & İade",
        "short": "Platform / İade",
        "description": "Uygulama destek hattı, iptal/iade süreçleri ve dijital kanal iletişim sorunları.",
    },
    "Belirsiz": {
        "label": "Belirsiz / Genel",
        "short": "Genel",
        "description": "Belirli bir operasyonel kategoriye ayrışmayan genel değerlendirmeler.",
    },
}

PLATFORM_META = {
    "yemeksepeti": "Yemeksepeti",
    "trendyol": "Trendyol Yemek",
    "migros": "Migros Yemek",
}

MONTH_NAMES_TR = [
    "", "Oca", "Şub", "Mar", "Nis", "May", "Haz",
    "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara",
]

KELLEY_META = {
    "ic_sistemik": {
        "label": "Bu Şubeye Özel İşleyiş Sorunu",
        "academic_label": "İçsel / Sistemik (Kelley)",
        "owner": "Restoran Müdürü",
        "tone": "danger",
        "summary": (
            "Sorun birden fazla dijital platformda ve aylardır sürüyor. "
            "Kök neden dış platformdan değil, şube içi mutfak, hazırlık veya paketleme akışından kaynaklanıyor."
        ),
    },
    "tekil_3p_kanal": {
        "label": "Yalnızca Tek Platformda Sorun",
        "academic_label": "Yüksek Ayırt Edicilik — Dışsal Kanal",
        "owner": "Platform / E-Ticaret Ekibi",
        "tone": "warning",
        "summary": (
            "Şikâyet oranı diğer kanallara kıyasla tek bir yemek platformunda belirgin şekilde yoğunlaşıyor. "
            "Şube müdahalesi yerine ilgili 3P platform SLA, kurye ve menü entegrasyonu incelenmelidir."
        ),
    },
    "merkez_tedarik": {
        "label": "Tüm Bölgede Ortak Ürün / Ambalaj Sorunu",
        "academic_label": "Yüksek Uzlaşım — Merkezi Standart",
        "owner": "Merkez Kalite & Tedarik",
        "tone": "warning",
        "summary": (
            "Bu şube bölge ortalamasının üzerinde bir anomali göstermiyor; ancak aynı ürün/paketleme şikâyeti "
            "bölgedeki tüm şubelerde kronik olarak yüksek. Merkezi reçete, ambalaj veya tedarik standardı incelenmelidir."
        ),
    },
    "bolge_kronik_surec": {
        "label": "Tüm Bölgede Ortak İşleyiş Sorunu",
        "academic_label": "Yüksek Uzlaşım — Bölgesel Operasyon Standardı",
        "owner": "Bölge Operasyon Standardı",
        "tone": "warning",
        "summary": (
            "Bu şube bölge ortalamasına yakın kalsa da sorun bölgedeki tüm şubelerde kronik biçimde yüksek. "
            "Yalnızca bu şubeye özel müdahale yerine tüm bölgede ortak kontrol listesi ve stok standardı uygulanmalıdır."
        ),
    },
    "gecici_izleme": {
        "label": "Normal Seviyede (Rutin Takip)",
        "academic_label": "Eşik Altı / Düşük Tutarlılık — İzleme Listesi",
        "owner": "",
        "tone": "neutral",
        "summary": (
            "Bu şubede seçili sorun hem bölge ortalamasının hem de kronik alarm eşiğinin altında (veya dönemsel) seyrediyor. "
            "Acil müdahale yerine rutin izleme yeterlidir."
        ),
    },
}

X_METRIC_META = {
    "orders_per_staff": {
        "label": "Çalışan Başına Günlük Sipariş",
        "unit": "sipariş/kişi",
        "description": "Günlük toplam sipariş adedinin vardiya çalışan sayısına bölünmesiyle elde edilen iş yükü yoğunluğu.",
    },
    "avg_prep_minutes": {
        "label": "Ortalama Hazırlık Süresi",
        "unit": "dk",
        "description": "Siparişin mutfaktan paketlenip teslime hazır hale gelmesine kadar geçen ortalama süre.",
    },
    "daily_orders": {
        "label": "Günlük Sipariş Hacmi",
        "unit": "sipariş/gün",
        "description": "Şubenin aylık ortalamada karşıladığı günlük toplam fiş/sipariş sayısı.",
    },
}


def _wilson_ci_95(k: int, n: int) -> tuple[float | None, float | None]:
    """Wilson score 95% confidence interval for a binomial proportion (in %)."""
    if n <= 0:
        return None, None
    z = 1.959964
    p = k / n
    denom = 1.0 + (z * z) / n
    center = p + (z * z) / (2.0 * n)
    half = z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * n)) / n)
    low = max(0.0, (center - half) / denom) * 100.0
    high = min(1.0, (center + half) / denom) * 100.0
    return round(low, 1), round(high, 1)


def month_label_tr(ym: str) -> str:
    try:
        y, m = ym.split("-")
        return f"{MONTH_NAMES_TR[int(m)]} {y[2:]}"
    except Exception:
        return ym


def get_or_create_rules(db: Session) -> AnalyticsRule:
    rule = db.query(AnalyticsRule).order_by(AnalyticsRule.id.asc()).first()
    if not rule:
        rule = AnalyticsRule()
        db.add(rule)
        db.commit()
        db.refresh(rule)
    return rule


def _load_region_data(db: Session, region_id: int | None = None):
    branch_q = db.query(Branch).filter(Branch.is_active.is_(True))
    if region_id is not None:
        branch_q = branch_q.filter(Branch.region_id == region_id)
    branches = branch_q.order_by(Branch.id.asc()).all()
    branch_ids = [b.id for b in branches]

    reviews = (
        db.query(Review)
        .options(joinedload(Review.aspects))
        .filter(Review.branch_id.in_(branch_ids))
        .all()
        if branch_ids
        else []
    )
    metrics = (
        db.query(BranchOperationalMetric)
        .filter(BranchOperationalMetric.branch_id.in_(branch_ids))
        .order_by(BranchOperationalMetric.month_key.asc())
        .all()
        if branch_ids
        else []
    )
    rules = get_or_create_rules(db)
    return branches, reviews, metrics, rules


def _active_months(reviews: list[Review], max_months: int = 8) -> list[str]:
    month_counts = Counter(r.month_key for r in reviews)
    months = sorted(m for m, c in month_counts.items() if c >= 3)
    if not months:
        months = sorted(month_counts.keys())
    return months[-max_months:]


def _review_has_neg_category(review: Review, category: str) -> bool:
    if category == "ALL":
        return any(a.sentiment == "negative" and a.category in OPERATIONAL_CATEGORIES for a in review.aspects)
    return any(a.category == category and a.sentiment == "negative" for a in review.aspects)


def _compute_kelley_diagnosis(
    branch: Branch,
    category: str,
    branch_reviews: list[Review],
    all_branch_rates: dict[int, float],
    active_months: list[str],
    rules: AnalyticsRule,
) -> dict[str, Any]:
    total = len(branch_reviews)
    neg_reviews = [r for r in branch_reviews if _review_has_neg_category(r, category)]
    neg_count = len(neg_reviews)
    rate_pct = round((neg_count / total) * 100, 1) if total else 0.0

    peer_rates = list(all_branch_rates.values())
    region_avg = round(sum(peer_rates) / len(peer_rates), 1) if peer_rates else 0.0
    delta_pp = round(rate_pct - region_avg, 1)

    # 1. Consensus (Uzlasim): majority of branches (>= 60%) above threshold = region-wide, 35-59% = partial, <35% = branch-specific
    high_branch_threshold = max(15.0, rules.chronic_threshold_pct * 0.8)
    branches_above = sum(1 for r in peer_rates if r >= high_branch_threshold)
    consensus_ratio = (branches_above / len(peer_rates)) if peer_rates else 0.0
    consensus_high = consensus_ratio >= 0.60
    consensus_partial = 0.35 <= consensus_ratio < 0.60

    # 2. Distinctiveness (Ayirt Edicilik): single 3P platform vs multi-channel
    platform_stats = {}
    for p_key, p_label in PLATFORM_META.items():
        p_revs = [r for r in branch_reviews if r.platform == p_key]
        p_neg = [r for r in p_revs if _review_has_neg_category(r, category)]
        p_rate = round((len(p_neg) / len(p_revs)) * 100, 1) if p_revs else 0.0
        platform_stats[p_key] = {
            "platform": p_key,
            "label": p_label,
            "total": len(p_revs),
            "neg_count": len(p_neg),
            "rate_pct": p_rate,
        }

    valid_platforms = [s for s in platform_stats.values() if s["total"] >= 10]
    dominant_platform = None
    single_channel = False
    dominant_but_multi = False
    if len(valid_platforms) >= 2:
        sorted_p = sorted(valid_platforms, key=lambda x: x["rate_pct"], reverse=True)
        top_p = sorted_p[0]
        others_avg = sum(x["rate_pct"] for x in sorted_p[1:]) / len(sorted_p[1:])
        gap = top_p["rate_pct"] - others_avg
        if gap >= rules.single_channel_gap_pp and top_p["neg_count"] >= 5:
            dominant_platform = top_p["platform"]
            # Truly single-channel ONLY if the other platforms are genuinely low/normal!
            if others_avg < 25.0 or others_avg <= top_p["rate_pct"] * 0.55:
                single_channel = True
            else:
                dominant_but_multi = True

    # 3. Consistency (Tutarlilik): consecutive recent months with complaints
    recent_months = active_months[-4:]
    monthly_counts = []
    max_streak = 0
    curr_streak = 0
    active_recent_months = 0
    for ym in recent_months:
        m_revs = [r for r in branch_reviews if r.month_key == ym]
        m_neg = sum(1 for r in m_revs if _review_has_neg_category(r, category))
        monthly_counts.append({"month": ym, "label": month_label_tr(ym), "neg_count": m_neg, "total": len(m_revs)})
        if m_neg >= 2:
            active_recent_months += 1
            curr_streak += 1
            max_streak = max(max_streak, curr_streak)
        else:
            curr_streak = 0

    consistent = max_streak >= rules.consistency_min_months

    status = (
        "anomaly"
        if delta_pp >= rules.anomaly_delta_pp
        else ("chronic_region" if region_avg >= rules.chronic_threshold_pct else "normal")
    )

    # Consistent 1-to-1 Kelley Decision Tree aligned with Regional Status:
    # 1. Normal band (neither anomaly nor region-wide chronic) -> calm watch/monitoring (unless strong single 3P channel spike)
    # 2. Region-wide chronic (not above region avg by +delta_pp, but region_avg >= chronic_threshold) -> Region-wide Chronic (Process or Central/Supply)
    # 3. Branch-level Anomaly (delta_pp >= anomaly_delta_pp) -> Internal Systemic OR Single 3P Channel
    if status == "normal":
        if single_channel and neg_count >= 8 and consistent:
            kelley_type = "tekil_3p_kanal"
        else:
            kelley_type = "gecici_izleme"
    elif status == "chronic_region":
        if single_channel and category in ("Teslimat_Hizi_Kurye", "Platform_Destek_Iade", "Sicaklik_Tazelik_Paketleme"):
            kelley_type = "tekil_3p_kanal"
        elif category in ("Sicaklik_Tazelik_Paketleme", "Fiyat_Porsiyon_Deger", "Urun_Lezzet_Hijyen"):
            kelley_type = "merkez_tedarik"
        else:
            kelley_type = "bolge_kronik_surec"
    else:
        # status == "anomaly"
        if not consistent and neg_count < 10:
            kelley_type = "gecici_izleme"
        elif single_channel and category in ("Teslimat_Hizi_Kurye", "Platform_Destek_Iade", "Sicaklik_Tazelik_Paketleme"):
            kelley_type = "tekil_3p_kanal"
        else:
            kelley_type = "ic_sistemik"

    meta = KELLEY_META[kelley_type]

    # Clean, manager-friendly labels for the 3 Kelley dimensions (full numbers stay in `?` detail tooltip!)
    if consensus_high and status == "anomaly":
        consensus_level = "Bölgede yaygın · bu şubede çok daha ağır"
    elif consensus_high:
        consensus_level = "Bölge genelinde yaygın"
    elif consensus_partial:
        consensus_level = "Bazı şubelerde de var"
    elif status == "anomaly":
        consensus_level = "Sadece bu şubede yüksek"
    else:
        consensus_level = "Düşük / normal"

    if single_channel:
        distinctiveness_level = f"Yalnızca {PLATFORM_META.get(dominant_platform, '')}"
    elif rate_pct >= 15.0:
        distinctiveness_level = "Tüm platformlarda var"
    else:
        distinctiveness_level = "Belirgin ayrışma yok"

    consistency_level = "Aylardır sürekli" if consistent else "Dönemsel / geçici"

    verdict_label = (
        f"Yalnızca {PLATFORM_META.get(dominant_platform, '')} Kaynaklı"
        if kelley_type == "tekil_3p_kanal" and dominant_platform
        else meta["label"]
    )

    return {
        "kelley_type": kelley_type,
        "label": verdict_label,
        "academic_label": meta["academic_label"],
        "owner": meta["owner"],
        "tone": meta["tone"],
        "summary": meta["summary"],
        "status": status,
        "rate_pct": rate_pct,
        "region_avg_pct": region_avg,
        "delta_pp": delta_pp,
        "neg_count": neg_count,
        "total_reviews": total,
        "dominant_platform": dominant_platform,
        "platform_breakdown": list(platform_stats.values()),
        "pillars": [
            {
                "key": "consensus",
                "question": "Diğer şubelerde de var mı?",
                "academic": "Uzlaşım",
                "level": consensus_level,
                "is_alert": status == "anomaly",
                "detail": (
                    f"Bölgedeki {branches_above}/{len(peer_rates)} şubede eşik üzerinde seyrediyor "
                    f"(bölge ort. %{region_avg}, bu şube farkı {delta_pp:+.1f}p)."
                ),
            },
            {
                "key": "distinctiveness",
                "question": "Tek platformda mı, hepsinde mi?",
                "academic": "Ayırt Edicilik",
                "level": distinctiveness_level,
                "is_alert": True if not single_channel and rate_pct >= 20 else single_channel,
                "detail": " · ".join(
                    f"{p['label']} %{p['rate_pct']}" for p in platform_stats.values() if p["total"] > 0
                ),
            },
            {
                "key": "consistency",
                "question": "Ne zamandır sürüyor?",
                "academic": "Tutarlılık",
                "level": consistency_level,
                "is_alert": consistent,
                "detail": (
                    f"Son {len(recent_months)} ayın {active_recent_months} ayında tekrar etti "
                    f"(en uzun seri: {max_streak} ardışık ay: "
                    + ", ".join(f"{m['label']}: {m['neg_count']}" for m in monthly_counts)
                    + ")."
                ),
            },
        ],
    }


def _compute_ols(points: list[dict[str, Any]]) -> dict[str, Any]:
    n = len(points)
    if n < 2:
        return {
            "n": n,
            "slope": 0.0,
            "intercept": 0.0,
            "r": 0.0,
            "r_squared": 0.0,
            "line_points": [],
            "interpretation": "Regresyon için yeterli gözlem noktası bulunmuyor.",
        }

    xs = [p["x"] for p in points]
    ys = [p["y"] for p in points]
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n

    sxx = sum((x - mean_x) ** 2 for x in xs)
    syy = sum((y - mean_y) ** 2 for y in ys)
    sxy = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))

    if sxx == 0 or syy == 0:
        slope = 0.0
        intercept = mean_y
        r = 0.0
    else:
        slope = sxy / sxx
        intercept = mean_y - slope * mean_x
        r = sxy / math.sqrt(sxx * syy)

    r_sq = r * r
    min_x, max_x = min(xs), max(xs)
    line_points = [
        [round(min_x, 2), round(slope * min_x + intercept, 2)],
        [round(max_x, 2), round(slope * max_x + intercept, 2)],
    ]

    direction = "pozitif" if r > 0.15 else ("negatif" if r < -0.15 else "zayıf")
    strength = "güçlü" if abs(r) >= 0.6 else ("orta düzeyde" if abs(r) >= 0.35 else "zayıf")
    if direction == "zayıf":
        interp = (
            f"Seçili operasyon metriği ile şikâyet oranı arasında belirgin doğrusal ilişki gözlenmiyor "
            f"(r = {r:.2f}, R² = {r_sq:.2f})."
        )
    else:
        interp = (
            f"{strength.capitalize()} {direction} ilişki tespit edildi (r = {r:.2f}, R² = {r_sq:.2f}): "
            f"bu operasyonel metrik şikâyet oranındaki değişkenliğin yaklaşık %{round(r_sq * 100)} kısmını açıklıyor."
        )

    return {
        "n": n,
        "slope": round(slope, 3),
        "intercept": round(intercept, 2),
        "r": round(r, 3),
        "r_squared": round(r_sq, 3),
        "line_points": line_points,
        "interpretation": interp,
    }


def compute_issues_overview(
    db: Session,
    selected_category: str = "Siparis_Dogrulugu_Eksik",
    platform_filter: str = "all",
    region_id: int | None = None,
) -> dict[str, Any]:
    if selected_category not in OPERATIONAL_CATEGORIES and selected_category != "ALL":
        selected_category = "Siparis_Dogrulugu_Eksik"

    branches, all_reviews, all_metrics, rules = _load_region_data(db, region_id=region_id)

    reviews = (
        [r for r in all_reviews if r.platform == platform_filter]
        if platform_filter in PLATFORM_META
        else all_reviews
    )
    active_months = _active_months(all_reviews, max_months=8)

    reviews_by_branch: dict[int, list[Review]] = defaultdict(list)
    for r in reviews:
        reviews_by_branch[r.branch_id].append(r)

    all_reviews_by_branch: dict[int, list[Review]] = defaultdict(list)
    for r in all_reviews:
        all_reviews_by_branch[r.branch_id].append(r)

    metrics_by_branch: dict[int, list[BranchOperationalMetric]] = defaultdict(list)
    for m in all_metrics:
        metrics_by_branch[m.branch_id].append(m)

    # Active open cases per branch/category
    open_cases = db.query(ActionCase).filter(ActionCase.status != "closed").all()
    open_case_counts = Counter((c.branch_id, c.category) for c in open_cases)

    # Precompute branch x category rates
    rates_matrix: dict[str, dict[int, float]] = {}
    counts_matrix: dict[str, dict[int, int]] = {}
    region_avg_by_cat: dict[str, float] = {}

    for cat in OPERATIONAL_CATEGORIES + ["ALL"]:
        rates_matrix[cat] = {}
        counts_matrix[cat] = {}
        for b in branches:
            b_revs = reviews_by_branch[b.id]
            neg_c = sum(1 for r in b_revs if _review_has_neg_category(r, cat))
            rate = round((neg_c / len(b_revs)) * 100, 1) if b_revs else 0.0
            rates_matrix[cat][b.id] = rate
            counts_matrix[cat][b.id] = neg_c
        vals = list(rates_matrix[cat].values())
        region_avg_by_cat[cat] = round(sum(vals) / len(vals), 1) if vals else 0.0

    # Category summary cards for the Issue-First selector
    categories_summary = []
    for cat in OPERATIONAL_CATEGORIES:
        reg_avg = region_avg_by_cat[cat]
        total_neg = sum(counts_matrix[cat].values())
        anomaly_branches = [
            b.short_name
            for b in branches
            if (rates_matrix[cat][b.id] - reg_avg) >= rules.anomaly_delta_pp
        ]
        top_b = max(branches, key=lambda b: rates_matrix[cat][b.id]) if branches else None
        categories_summary.append({
            "category": cat,
            "label": CATEGORY_META[cat]["label"],
            "short": CATEGORY_META[cat]["short"],
            "description": CATEGORY_META[cat]["description"],
            "total_neg": total_neg,
            "region_avg_pct": reg_avg,
            "anomaly_count": len(anomaly_branches),
            "anomaly_branches": anomaly_branches,
            "is_chronic_region": reg_avg >= rules.chronic_threshold_pct,
            "top_branch_name": top_b.short_name if top_b else "",
            "top_branch_rate": rates_matrix[cat][top_b.id] if top_b else 0.0,
        })
    categories_summary.sort(key=lambda x: (-x["anomaly_count"], -x["region_avg_pct"]))

    # Selected issue metrics
    sel_reg_avg = region_avg_by_cat[selected_category]
    sel_total_neg = sum(counts_matrix[selected_category].values())
    total_reviews_count = len(reviews)
    avg_rating = round(sum(r.rating for r in reviews) / total_reviews_count, 2) if total_reviews_count else 0.0

    peak_branch = max(branches, key=lambda b: rates_matrix[selected_category][b.id]) if branches else None

    # Platform-based time series (uses all_reviews so 3 platform lines are always comparable!)
    platform_series: dict[str, list[dict[str, Any]]] = {p: [] for p in PLATFORM_META}
    overall_series: list[dict[str, Any]] = []
    for ym in active_months:
        m_all = [r for r in all_reviews if r.month_key == ym]
        m_all_neg = sum(1 for r in m_all if _review_has_neg_category(r, selected_category))
        overall_series.append({
            "month": ym,
            "label": month_label_tr(ym),
            "total": len(m_all),
            "neg_count": m_all_neg,
            "rate_pct": round((m_all_neg / len(m_all)) * 100, 1) if len(m_all) >= 1 else None,
        })
        for p_key in PLATFORM_META:
            mp = [r for r in m_all if r.platform == p_key]
            mp_neg = sum(1 for r in mp if _review_has_neg_category(r, selected_category))
            ci_low, ci_high = _wilson_ci_95(mp_neg, len(mp))
            platform_series[p_key].append({
                "month": ym,
                "label": month_label_tr(ym),
                "total": len(mp),
                "neg_count": mp_neg,
                "low_sample": 0 < len(mp) < rules.min_reviews_for_trend,
                "ci_low": ci_low,
                "ci_high": ci_high,
                "rate_pct": round((mp_neg / len(mp)) * 100, 1) if len(mp) >= 1 else None,
            })

    # Month-over-month delta for selected issue
    valid_overall = [pt for pt in overall_series if pt["rate_pct"] is not None]
    mom_delta = (
        round(valid_overall[-1]["rate_pct"] - valid_overall[-2]["rate_pct"], 1)
        if len(valid_overall) >= 2
        else 0.0
    )

    # Map points, %100 stacked comparison, and interactive table rows
    map_branches = []
    stacked_100 = []
    table_rows = []

    for b in branches:
        b_revs = reviews_by_branch[b.id]
        b_total = len(b_revs)
        b_rating = round(sum(r.rating for r in b_revs) / b_total, 2) if b_total else 0.0
        sel_neg = counts_matrix[selected_category][b.id]
        sel_rate = rates_matrix[selected_category][b.id]
        delta_pp = round(sel_rate - sel_reg_avg, 1)
        status = (
            "anomaly"
            if delta_pp >= rules.anomaly_delta_pp
            else ("chronic_region" if sel_reg_avg >= rules.chronic_threshold_pct else "normal")
        )

        # Latest operational metrics for branch
        b_metrics = metrics_by_branch[b.id]
        latest_m = b_metrics[-1] if b_metrics else None
        orders_per_staff = (
            round(latest_m.daily_orders / latest_m.staff_count, 1)
            if latest_m and latest_m.staff_count > 0
            else 0.0
        )

        # Sparkline over active_months for selected category
        sparkline = []
        for ym in active_months[-6:]:
            bm_revs = [r for r in b_revs if r.month_key == ym]
            bm_neg = sum(1 for r in bm_revs if _review_has_neg_category(r, selected_category))
            sparkline.append({
                "month": ym,
                "label": month_label_tr(ym),
                "rate_pct": round((bm_neg / len(bm_revs)) * 100, 1) if len(bm_revs) >= 2 else 0.0,
                "neg_count": bm_neg,
                "total": len(bm_revs),
            })

        # Quick Kelley summary for selected category (if specific category)
        kelley_short = None
        if selected_category != "ALL":
            k_diag = _compute_kelley_diagnosis(
                b,
                selected_category,
                all_reviews_by_branch[b.id],
                rates_matrix[selected_category],
                active_months,
                rules,
            )
            kelley_short = k_diag["label"]

        # %100 stacked breakdown (Selected Issue vs Other Negative vs Non-Negative/Positive)
        other_neg = sum(
            1
            for r in b_revs
            if not _review_has_neg_category(r, selected_category)
            and any(a.sentiment == "negative" for a in r.aspects)
        )
        clean_cnt = max(0, b_total - sel_neg - other_neg)
        sel_pct_100 = round((sel_neg / b_total) * 100, 1) if b_total else 0.0
        other_pct_100 = round((other_neg / b_total) * 100, 1) if b_total else 0.0
        clean_pct_100 = round(max(0.0, 100.0 - sel_pct_100 - other_pct_100), 1) if b_total else 0.0

        stacked_100.append({
            "branch_id": b.id,
            "short_name": b.short_name,
            "total_reviews": b_total,
            "selected_count": sel_neg,
            "selected_pct": sel_pct_100,
            "other_neg_count": other_neg,
            "other_neg_pct": other_pct_100,
            "clean_count": clean_cnt,
            "clean_pct": clean_pct_100,
            "status": status,
            "delta_pp": delta_pp,
        })

        map_branches.append({
            "branch_id": b.id,
            "code": b.code,
            "name": b.name,
            "short_name": b.short_name,
            "district": b.district,
            "address": b.address,
            "branch_type": b.branch_type,
            "lat": b.lat,
            "lng": b.lng,
            "total_reviews": b_total,
            "avg_rating": b_rating,
            "issue_neg_count": sel_neg,
            "issue_rate_pct": sel_rate,
            "region_avg_pct": sel_reg_avg,
            "delta_pp": delta_pp,
            "status": status,
            "kelley_label": kelley_short or "Genel Değerlendirme",
            "orders_per_staff": orders_per_staff,
            "staff_count": latest_m.staff_count if latest_m else 0,
            "daily_orders": latest_m.daily_orders if latest_m else 0,
            "avg_prep_minutes": latest_m.avg_prep_minutes if latest_m else 0.0,
            "open_cases": open_case_counts.get((b.id, selected_category), 0),
        })

        all_cat_cells = {}
        for cat in OPERATIONAL_CATEGORIES:
            c_rate = rates_matrix[cat][b.id]
            c_delta = round(c_rate - region_avg_by_cat[cat], 1)
            c_status = (
                "anomaly"
                if c_delta >= rules.anomaly_delta_pp
                else ("chronic_region" if region_avg_by_cat[cat] >= rules.chronic_threshold_pct else "normal")
            )
            all_cat_cells[cat] = {
                "rate_pct": c_rate,
                "neg_count": counts_matrix[cat][b.id],
                "delta_pp": c_delta,
                "status": c_status,
            }

        table_rows.append({
            "branch_id": b.id,
            "short_name": b.short_name,
            "name": b.name,
            "branch_type": b.branch_type,
            "total_reviews": b_total,
            "avg_rating": b_rating,
            "issue_neg_count": sel_neg,
            "issue_rate_pct": sel_rate,
            "delta_pp": delta_pp,
            "status": status,
            "kelley_label": kelley_short or "Genel",
            "orders_per_staff": orders_per_staff,
            "staff_count": latest_m.staff_count if latest_m else 0,
            "avg_prep_minutes": latest_m.avg_prep_minutes if latest_m else 0.0,
            "open_cases": open_case_counts.get((b.id, selected_category), 0),
            "sparkline": sparkline,
            "categories": all_cat_cells,
        })

    table_rows.sort(key=lambda x: (-x["issue_rate_pct"], -x["issue_neg_count"]))
    stacked_100.sort(key=lambda x: -x["selected_pct"])

    anomaly_branches_list = [
        {
            "branch_id": r["branch_id"],
            "short_name": r["short_name"],
            "rate_pct": r["issue_rate_pct"],
            "delta_pp": r["delta_pp"],
        }
        for r in table_rows
        if r["status"] == "anomaly"
    ]
    selected_issue_open_cases = sum(
        1 for c in open_cases if selected_category == "ALL" or c.category == selected_category
    )

    return {
        "selected_category": selected_category,
        "selected_category_label": (
            "Tüm Operasyonel Sorunlar" if selected_category == "ALL" else CATEGORY_META[selected_category]["label"]
        ),
        "selected_category_description": (
            "6 operasyonel kategorinin tamamında olumsuz geri bildirim özeti."
            if selected_category == "ALL"
            else CATEGORY_META[selected_category]["description"]
        ),
        "platform_filter": platform_filter,
        "rules": {
            "anomaly_delta_pp": rules.anomaly_delta_pp,
            "chronic_threshold_pct": rules.chronic_threshold_pct,
            "consistency_min_months": rules.consistency_min_months,
            "single_channel_gap_pp": rules.single_channel_gap_pp,
            "min_reviews_for_trend": rules.min_reviews_for_trend,
        },
        "kpis": {
            "total_reviews": total_reviews_count,
            "avg_rating": avg_rating,
            "selected_neg_count": sel_total_neg,
            "region_avg_pct": sel_reg_avg,
            "anomaly_branch_count": len(anomaly_branches_list),
            "anomaly_branches": anomaly_branches_list,
            "peak_branch_name": peak_branch.short_name if peak_branch else "-",
            "peak_branch_rate": rates_matrix[selected_category][peak_branch.id] if peak_branch else 0.0,
            "peak_branch_delta": round(
                (rates_matrix[selected_category][peak_branch.id] - sel_reg_avg), 1
            )
            if peak_branch
            else 0.0,
            "mom_delta_pp": mom_delta,
            "active_open_cases": len(open_cases),
            "selected_issue_open_cases": selected_issue_open_cases,
        },
        "all_issues_summary": {
            "category": "ALL",
            "label": "Tüm Operasyonel Sorunlar",
            "short": "Tüm Sorunlar",
            "total_neg": sum(counts_matrix["ALL"].values()),
            "region_avg_pct": region_avg_by_cat["ALL"],
            "anomaly_count": sum(
                1 for b in branches if (rates_matrix["ALL"][b.id] - region_avg_by_cat["ALL"]) >= rules.anomaly_delta_pp
            ),
        },
        "categories_summary": categories_summary,
        "map_branches": map_branches,
        "stacked_100": stacked_100,
        "platform_time_series": {
            "months": [month_label_tr(m) for m in active_months],
            "month_keys": active_months,
            "overall": overall_series,
            "platforms": [
                {"key": p_key, "label": PLATFORM_META[p_key], "points": platform_series[p_key]}
                for p_key in PLATFORM_META
            ],
        },
        "table_rows": table_rows,
        "region_category_averages": {cat: region_avg_by_cat[cat] for cat in OPERATIONAL_CATEGORIES},
    }


def compute_branch_diagnosis(
    db: Session,
    branch_id: int,
    category: str = "Siparis_Dogrulugu_Eksik",
    x_metric: str = "orders_per_staff",
) -> dict[str, Any]:
    if category != "ALL" and category not in OPERATIONAL_CATEGORIES:
        category = "Siparis_Dogrulugu_Eksik"
    if x_metric not in X_METRIC_META:
        x_metric = "orders_per_staff"

    branches, all_reviews, all_metrics, rules = _load_region_data(db)
    target_branch = next((b for b in branches if b.id == branch_id), None)
    if not target_branch:
        raise ValueError("Şube bulunamadı.")

    active_months = _active_months(all_reviews, max_months=8)
    reviews_by_branch: dict[int, list[Review]] = defaultdict(list)
    for r in all_reviews:
        reviews_by_branch[r.branch_id].append(r)

    all_branch_rates: dict[int, float] = {}
    for b in branches:
        b_revs = reviews_by_branch[b.id]
        neg_c = sum(1 for r in b_revs if _review_has_neg_category(r, category))
        all_branch_rates[b.id] = round((neg_c / len(b_revs)) * 100, 1) if b_revs else 0.0

    b_revs = reviews_by_branch[target_branch.id]
    diagnosis = _compute_kelley_diagnosis(
        target_branch, category, b_revs, all_branch_rates, active_months, rules
    )

    # Sub-issues & mentioned products for this branch + category (or ALL)
    sub_counter = Counter()
    prod_counter = Counter()
    for r in b_revs:
        matched = False
        for a in r.aspects:
            if a.sentiment == "negative" and (
                (category == "ALL" and a.category in OPERATIONAL_CATEGORIES)
                or a.category == category
            ):
                matched = True
                if a.sub_issue:
                    sub_counter[a.sub_issue] += 1
        if matched:
            try:
                for p in json.loads(r.mentioned_products_json or "[]"):
                    if p:
                        prod_counter[p] += 1
            except Exception:
                pass

    top_sub_issues = [
        {"sub_issue": k, "label": k.replace("_", " ").capitalize(), "count": v}
        for k, v in sub_counter.most_common(6)
    ]
    top_products = [
        {"product": k, "count": v}
        for k, v in prod_counter.most_common(6)
    ]

    # Branch platform monthly time series — Wilson 95% CI + Visual Uncertainty Encoding (no hidden months!)
    branch_platform_series = []
    for p_key, p_label in PLATFORM_META.items():
        pts = []
        for ym in active_months:
            m_revs = [r for r in b_revs if r.month_key == ym and r.platform == p_key]
            m_neg = sum(1 for r in m_revs if _review_has_neg_category(r, category))
            ci_low, ci_high = _wilson_ci_95(m_neg, len(m_revs))
            pts.append({
                "month": ym,
                "label": month_label_tr(ym),
                "total": len(m_revs),
                "neg_count": m_neg,
                "low_sample": 0 < len(m_revs) < rules.min_reviews_for_trend,
                "ci_low": ci_low,
                "ci_high": ci_high,
                "rate_pct": round((m_neg / len(m_revs)) * 100, 1) if len(m_revs) >= 1 else None,
            })
        branch_platform_series.append({"key": p_key, "label": p_label, "points": pts})

    # Operational telemetry comparison: this branch vs region average
    metrics_by_branch: dict[int, list[BranchOperationalMetric]] = defaultdict(list)
    metrics_lookup: dict[tuple[int, str], BranchOperationalMetric] = {}
    for m in all_metrics:
        metrics_by_branch[m.branch_id].append(m)
        metrics_lookup[(m.branch_id, m.month_key)] = m

    def _latest_telemetry(rows: list[BranchOperationalMetric]) -> dict[str, Any]:
        if not rows:
            return {
                "staff_count": 0,
                "daily_orders": 0,
                "orders_per_staff": 0.0,
                "avg_prep_minutes": 0.0,
                "courier_count": 0,
                "data_source": "calibrated_synthetic",
            }
        latest = rows[-1]
        ops = round(latest.daily_orders / latest.staff_count, 1) if latest.staff_count else 0.0
        return {
            "staff_count": int(latest.staff_count),
            "daily_orders": int(latest.daily_orders),
            "orders_per_staff": ops,
            "avg_prep_minutes": round(float(latest.avg_prep_minutes), 1),
            "courier_count": int(latest.courier_count),
            "data_source": latest.data_source,
        }

    latest_per_branch = [
        metrics_by_branch[b.id][-1] for b in branches if metrics_by_branch[b.id]
    ]
    branch_tel = _latest_telemetry(metrics_by_branch[target_branch.id])
    if latest_per_branch:
        n_b = len(latest_per_branch)
        region_tel = {
            "staff_count": int(round(sum(x.staff_count for x in latest_per_branch) / n_b)),
            "daily_orders": int(round(sum(x.daily_orders for x in latest_per_branch) / n_b)),
            "orders_per_staff": round(
                sum((x.daily_orders / x.staff_count) for x in latest_per_branch if x.staff_count) / n_b, 1
            ),
            "avg_prep_minutes": round(sum(x.avg_prep_minutes for x in latest_per_branch) / n_b, 1),
            "courier_count": int(round(sum(x.courier_count for x in latest_per_branch) / n_b)),
            "data_source": "calibrated_synthetic",
        }
    else:
        region_tel = _latest_telemetry([])

    # Cross-branch Scatter Plot + OLS Regression (monthly branch points across all branches!)
    scatter_points = []
    for b in branches:
        for ym in active_months:
            m_row = metrics_lookup.get((b.id, ym))
            if not m_row:
                continue
            bm_revs = [r for r in reviews_by_branch[b.id] if r.month_key == ym]
            if len(bm_revs) < rules.min_reviews_for_trend:
                continue
            bm_neg = sum(1 for r in bm_revs if _review_has_neg_category(r, category))
            y_rate = round((bm_neg / len(bm_revs)) * 100, 1)

            if x_metric == "orders_per_staff":
                x_val = round(m_row.daily_orders / m_row.staff_count, 2) if m_row.staff_count else 0.0
            elif x_metric == "avg_prep_minutes":
                x_val = round(m_row.avg_prep_minutes, 2)
            elif x_metric == "daily_orders":
                x_val = float(m_row.daily_orders)
            elif x_metric == "courier_count":
                x_val = float(m_row.courier_count)
            else:
                x_val = float(m_row.staff_count)

            scatter_points.append({
                "branch_id": b.id,
                "branch_name": b.short_name,
                "is_selected": b.id == target_branch.id,
                "month": ym,
                "month_label": month_label_tr(ym),
                "x": x_val,
                "y": y_rate,
                "review_count": len(bm_revs),
                "neg_count": bm_neg,
            })

    regression = _compute_ols(scatter_points)

    # Branch-level summary points (1 labeled point per branch -> much easier for managers to read in 3 seconds!)
    branch_summary_points = []
    for b in branches:
        b_m_rows = metrics_by_branch[b.id]
        b_revs_all = reviews_by_branch[b.id]
        if not b_m_rows or not b_revs_all:
            continue
        b_neg_all = sum(1 for r in b_revs_all if _review_has_neg_category(r, category))
        y_b = round((b_neg_all / len(b_revs_all)) * 100, 1)
        b_tel_avg = _latest_telemetry(b_m_rows)
        if x_metric == "orders_per_staff":
            x_b = b_tel_avg["orders_per_staff"]
        elif x_metric == "avg_prep_minutes":
            x_b = b_tel_avg["avg_prep_minutes"]
        elif x_metric == "daily_orders":
            x_b = b_tel_avg["daily_orders"]
        elif x_metric == "courier_count":
            x_b = b_tel_avg["courier_count"]
        else:
            x_b = b_tel_avg["staff_count"]
        branch_summary_points.append({
            "branch_id": b.id,
            "branch_name": b.short_name,
            "is_selected": b.id == target_branch.id,
            "month": "ALL",
            "month_label": "8 Ay Ort.",
            "x": float(x_b),
            "y": y_b,
            "review_count": len(b_revs_all),
            "neg_count": b_neg_all,
        })
    branch_regression = _compute_ols(branch_summary_points)

    # Plain-Turkish manager takeaway for Cross Analysis
    reg_r = branch_regression["r"]
    x_label_lower = X_METRIC_META[x_metric]["label"].lower()
    if reg_r >= 0.35:
        manager_takeaway = (
            f"Bölge genelinde {x_label_lower} yükseldikçe bu şikâyetin oranı da artıyor "
            f"(sağ-üst köşe yüksek riskli şubeler). "
            f"{target_branch.short_name} şubesi bu eksende "
            f"{'bölge ortalamasının üzerinde' if branch_tel[x_metric] >= region_tel[x_metric] else 'bölge ortalamasının altında'} konumlanıyor."
        )
    elif reg_r <= -0.35:
        manager_takeaway = (
            f"Bölge genelinde {x_label_lower} arttıkça bu şikâyet oranı düşüyor "
            f"(daha yüksek kapasite şikâyeti azaltıyor). "
            f"{target_branch.short_name} şubesinin kapasitesi bölge ortalamasına göre incelenebilir."
        )
    else:
        manager_takeaway = (
            f"{X_METRIC_META[x_metric]['label']} ile bu şikâyet arasında tek başına güçlü bir doğrusal bağ görünmüyor; "
            f"sorun kapasiteden çok süreç disiplini veya farklı bir operasyon faktöründen kaynaklanıyor olabilir."
        )

    # All categories quick switcher for this branch
    branch_categories = []
    for cat in OPERATIONAL_CATEGORIES:
        b_neg = sum(1 for r in b_revs if _review_has_neg_category(r, cat))
        b_rate = round((b_neg / len(b_revs)) * 100, 1) if b_revs else 0.0
        cat_peer_rates = [
            round((sum(1 for r in reviews_by_branch[b.id] if _review_has_neg_category(r, cat)) / len(reviews_by_branch[b.id])) * 100, 1)
            if reviews_by_branch[b.id] else 0.0
            for b in branches
        ]
        reg_mean = round(sum(cat_peer_rates) / len(cat_peer_rates), 1) if cat_peer_rates else 0.0
        d_pp = round(b_rate - reg_mean, 1)
        branch_categories.append({
            "category": cat,
            "label": CATEGORY_META[cat]["label"],
            "short": CATEGORY_META[cat]["short"],
            "rate_pct": b_rate,
            "region_avg_pct": reg_mean,
            "neg_count": b_neg,
            "delta_pp": d_pp,
            "status": (
                "anomaly"
                if d_pp >= rules.anomaly_delta_pp
                else ("chronic_region" if reg_mean >= rules.chronic_threshold_pct else "normal")
            ),
        })

    # Active open action cases for this branch (for Genel Özet view!)
    branch_cases = (
        db.query(ActionCase)
        .filter(ActionCase.branch_id == target_branch.id, ActionCase.status != "closed")
        .order_by(ActionCase.updated_at.desc())
        .all()
    )
    branch_open_cases = [
        {
            "id": c.id,
            "case_code": c.case_code,
            "category": c.category,
            "category_label": CATEGORY_META.get(c.category, {}).get("short", c.category),
            "title": c.title,
            "current_step": c.current_step,
            "status": c.status,
            "baseline_rate_pct": c.baseline_rate_pct,
            "target_rate_pct": c.target_rate_pct,
        }
        for c in branch_cases
    ]

    # Overall ALL-issues rate for this branch (for sticky Genel Özet pill!)
    all_neg_b = sum(1 for r in b_revs if _review_has_neg_category(r, "ALL"))
    all_rate_b = round((all_neg_b / len(b_revs)) * 100, 1) if b_revs else 0.0

    # Sample evidence quotes for the LLM Coming Soon preview
    sample_quotes = []
    for r in sorted(b_revs, key=lambda x: x.review_date, reverse=True):
        for a in r.aspects:
            if a.category == category and a.sentiment == "negative" and a.rationale_quote:
                sample_quotes.append(a.rationale_quote)
                break
        if len(sample_quotes) >= 3:
            break

    peer_rates_vals = list(all_branch_rates.values())
    sel_cat_reg_mean = round(sum(peer_rates_vals) / len(peer_rates_vals), 1) if peer_rates_vals else 0.0
    branches_list_enriched = []
    for b in branches:
        b_rate = all_branch_rates.get(b.id, 0.0)
        b_delta = round(b_rate - sel_cat_reg_mean, 1)
        b_status = (
            "anomaly"
            if b_delta >= rules.anomaly_delta_pp
            else ("chronic_region" if sel_cat_reg_mean >= rules.chronic_threshold_pct else "normal")
        )
        branches_list_enriched.append({
            "id": b.id,
            "short_name": b.short_name,
            "name": b.name,
            "rate_pct": b_rate,
            "status": b_status,
        })
    branches_list_enriched.sort(key=lambda x: -x["rate_pct"])

    return {
        "branch": {
            "id": target_branch.id,
            "name": target_branch.name,
            "short_name": target_branch.short_name,
            "district": target_branch.district,
            "address": target_branch.address,
            "branch_type": target_branch.branch_type,
            "lat": target_branch.lat,
            "lng": target_branch.lng,
            "total_reviews": len(b_revs),
            "avg_rating": round(sum(r.rating for r in b_revs) / len(b_revs), 2) if b_revs else 0.0,
        },
        "branches_list": branches_list_enriched,
        "selected_category": category,
        "selected_category_label": (
            "Genel Özet (Tüm Sorunlar)" if category == "ALL" else CATEGORY_META[category]["label"]
        ),
        "all_issues_rate_pct": all_rate_b,
        "branch_open_cases": branch_open_cases,
        "branch_categories": branch_categories,
        "diagnosis": diagnosis,
        "top_sub_issues": top_sub_issues,
        "top_products": top_products,
        "branch_platform_series": {
            "months": [month_label_tr(m) for m in active_months],
            "platforms": branch_platform_series,
        },
        "operational_telemetry": {
            "branch": branch_tel,
            "region_avg": region_tel,
            "calibration_note": (
                "Şube çalışan sayısı, günlük sipariş ve hazırlık süresi verileri Şube Müdürü veya Analist tarafından güncellendikçe tüm grafikler anlık yenilenir."
            ),
        },
        "cross_analysis": {
            "x_metric": x_metric,
            "x_metric_meta": X_METRIC_META[x_metric],
            "available_metrics": [
                {"key": k, **v} for k, v in X_METRIC_META.items()
            ],
            "points": scatter_points,
            "regression": regression,
            "branch_points": branch_summary_points,
            "branch_regression": branch_regression,
            "region_x_avg": float(region_tel[x_metric]),
            "region_y_avg": float(diagnosis["region_avg_pct"]),
            "manager_takeaway": manager_takeaway,
        },
        "llm_module": {
            "status": "coming_soon",
            "title": "Dinamik Veriye Dayalı AI Aksiyon Önerisi",
            "description": (
                "API anahtarı bağlandığında bu şubenin gerçek yorum kanıtları, alt-sorun frekansları, "
                "platform trendi ve operasyonel iş yükü dinamik prompt ile LLM'e aktarılıp özel aksiyon planı üretilecektir."
            ),
            "planned_inputs": {
                "branch": target_branch.short_name,
                "category": "Tüm Operasyonel Sorunlar" if category == "ALL" else CATEGORY_META[category]["label"],
                "complaint_rate": f"%{diagnosis['rate_pct']} ({diagnosis['delta_pp']:+.1f}p bölge farkı)",
                "kelley_diagnosis": diagnosis["label"],
                "top_sub_issues": [s["label"] for s in top_sub_issues[:3]],
                "orders_per_staff": f"{branch_tel['orders_per_staff']} sipariş/çalışan (bölge ort. {region_tel['orders_per_staff']})",
                "avg_prep_minutes": f"{branch_tel['avg_prep_minutes']} dk (bölge ort. {region_tel['avg_prep_minutes']} dk)",
                "sample_quotes": sample_quotes,
            },
        },
    }


def compute_my_branch_overview(db: Session, branch_id: int) -> dict[str, Any]:
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise ValueError("Şube bulunamadı.")

    reviews = (
        db.query(Review)
        .options(joinedload(Review.aspects))
        .filter(Review.branch_id == branch_id)
        .order_by(Review.review_date.desc())
        .all()
    )
    metrics = (
        db.query(BranchOperationalMetric)
        .filter(BranchOperationalMetric.branch_id == branch_id)
        .order_by(BranchOperationalMetric.month_key.asc())
        .all()
    )
    cases = (
        db.query(ActionCase)
        .filter(ActionCase.branch_id == branch_id)
        .order_by(ActionCase.updated_at.desc())
        .all()
    )

    total = len(reviews)
    avg_rating = round(sum(r.rating for r in reviews) / total, 2) if total else 0.0
    active_months = _active_months(reviews, max_months=8)

    category_breakdown = []
    for cat in OPERATIONAL_CATEGORIES:
        neg_c = sum(1 for r in reviews if _review_has_neg_category(r, cat))
        category_breakdown.append({
            "category": cat,
            "label": CATEGORY_META[cat]["label"],
            "short": CATEGORY_META[cat]["short"],
            "neg_count": neg_c,
            "rate_pct": round((neg_c / total) * 100, 1) if total else 0.0,
        })
    category_breakdown.sort(key=lambda x: -x["rate_pct"])

    rules = get_or_create_rules(db)
    # Platform monthly trend (overall negative rate) with Wilson 95% CI (no hidden low-sample months!)
    platform_series = []
    for p_key, p_label in PLATFORM_META.items():
        pts = []
        for ym in active_months:
            mp = [r for r in reviews if r.month_key == ym and r.platform == p_key]
            mp_neg = sum(1 for r in mp if _review_has_neg_category(r, "ALL"))
            ci_low, ci_high = _wilson_ci_95(mp_neg, len(mp))
            pts.append({
                "month": ym,
                "label": month_label_tr(ym),
                "total": len(mp),
                "neg_count": mp_neg,
                "low_sample": 0 < len(mp) < rules.min_reviews_for_trend,
                "ci_low": ci_low,
                "ci_high": ci_high,
                "rate_pct": round((mp_neg / len(mp)) * 100, 1) if len(mp) >= 1 else None,
            })
        platform_series.append({"key": p_key, "label": p_label, "points": pts})

    # Platform overall breakdown + top sub-issues & products for Branch Manager daily briefing
    platform_breakdown = []
    for p_key, p_label in PLATFORM_META.items():
        p_revs = [r for r in reviews if r.platform == p_key]
        p_neg = sum(1 for r in p_revs if _review_has_neg_category(r, "ALL"))
        platform_breakdown.append({
            "platform": p_key,
            "label": p_label,
            "total": len(p_revs),
            "neg_count": p_neg,
            "rate_pct": round((p_neg / len(p_revs)) * 100, 1) if p_revs else 0.0,
        })

    sub_counter = Counter()
    prod_counter = Counter()
    for r in reviews:
        has_neg = False
        for a in r.aspects:
            if a.sentiment == "negative" and a.category in OPERATIONAL_CATEGORIES:
                has_neg = True
                if a.sub_issue:
                    sub_counter[a.sub_issue] += 1
        if has_neg:
            try:
                for p in json.loads(r.mentioned_products_json or "[]"):
                    if p:
                        prod_counter[p] += 1
            except Exception:
                pass

    top_sub_issues = [
        {"sub_issue": k, "label": k.replace("_", " ").capitalize(), "count": v}
        for k, v in sub_counter.most_common(6)
    ]
    top_products = [
        {"product": k, "count": v}
        for k, v in prod_counter.most_common(6)
    ]

    latest_m = metrics[-1] if metrics else None
    recent_reviews = []
    for r in reviews[:15]:
        neg_aspects = [a for a in r.aspects if a.sentiment == "negative"]
        if not neg_aspects:
            continue
        recent_reviews.append({
            "id": r.id,
            "review_code": r.review_code,
            "platform": PLATFORM_META.get(r.platform, r.platform),
            "review_date": r.review_date,
            "rating": r.rating,
            "text": r.text,
            "severity_flag": r.severity_flag,
            "aspects": [
                {
                    "id": a.id,
                    "category": a.category,
                    "category_label": CATEGORY_META.get(a.category, {}).get("label", a.category),
                    "sub_issue": a.sub_issue,
                    "rationale_quote": a.rationale_quote,
                }
                for a in neg_aspects
            ],
        })

    return {
        "branch": {
            "id": branch.id,
            "name": branch.name,
            "short_name": branch.short_name,
            "district": branch.district,
            "address": branch.address,
            "branch_type": branch.branch_type,
        },
        "kpis": {
            "total_reviews": total,
            "avg_rating": avg_rating,
            "active_cases": sum(1 for c in cases if c.status != "closed"),
            "waiting_my_action": sum(
                1 for c in cases if c.current_step == 3 and c.status in ("waiting_branch_feedback", "revision_requested")
            ),
            "top_issue_label": category_breakdown[0]["short"] if category_breakdown else "-",
            "top_issue_rate": category_breakdown[0]["rate_pct"] if category_breakdown else 0.0,
        },
        "operational": {
            "staff_count": latest_m.staff_count if latest_m else 0,
            "daily_orders": latest_m.daily_orders if latest_m else 0,
            "orders_per_staff": round(latest_m.daily_orders / latest_m.staff_count, 1) if latest_m and latest_m.staff_count else 0.0,
            "avg_prep_minutes": latest_m.avg_prep_minutes if latest_m else 0.0,
            "courier_count": latest_m.courier_count if latest_m else 0,
        },
        "category_breakdown": category_breakdown,
        "platform_breakdown": platform_breakdown,
        "top_sub_issues": top_sub_issues,
        "top_products": top_products,
        "platform_time_series": {
            "months": [month_label_tr(m) for m in active_months],
            "platforms": platform_series,
        },
        "recent_reviews": recent_reviews,
    }
