#!/usr/bin/env python3
"""
Rule-Based Cross-Diagnosis, Monthly Baseline/Anomaly Analytics & Grounded Top-3 Action Selector.
NO AI is used here — 100% deterministic, auditable business logic grounded in:
- Kelley's Attribution Theory (Robbins & Judge, 2022; Schmitt, 2014)
- TAB Gida 2025 Annual Report department hierarchy
- 16-item citation-backed action catalog (data/03_catalog/action_catalog.json)

Baseline & Anomaly Design:
1. Primary Time Granularity: Monthly (last 8 active months, 2026-04..2026-11),
   avoiding artificial weekly spikes caused by relative platform dates ("1 Ay Once", "2 Ay Once").
2. Regional Peer Baseline (Heatmap): Compares each branch's category complaint rate
   against the region's mean for that category:
     - anomaly        : branch_rate - region_mean >= +4.0 pp (above-normal branch outlier)
     - chronic_region : region_mean >= 25.0% and delta < +4.0 pp (region-wide chronic issue)
     - normal         : within normal band
3. Branch Self-Baseline (Time Trend): Compares each month's complaint rate against the
   branch's own historical average; flags anomaly only when rate >= baseline + 10.0 pp (n >= 5).

Outputs:
  src/data/kds_bundle.json
"""

import json
import statistics
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ANALYZED_PATH = ROOT / "data" / "02_processed" / "reviews_absa.json"
CATALOG_PATH = ROOT / "data" / "03_catalog" / "action_catalog.json"
METRICS_PATH = ROOT / "data" / "04_validation" / "evaluation_metrics.json"
OUT_BUNDLE = ROOT / "src" / "data" / "kds_bundle.json"

OPERATIONAL_CATEGORIES = [
    "Siparis_Dogrulugu_Eksik",
    "Sicaklik_Tazelik_Paketleme",
    "Urun_Lezzet_Hijyen",
    "Teslimat_Hizi_Kurye",
    "Fiyat_Porsiyon_Deger",
    "Platform_Destek_Iade",
]

CATEGORY_LABELS = {
    "Siparis_Dogrulugu_Eksik": "Sipariş Doğruluğu & Eksik Ürün",
    "Sicaklik_Tazelik_Paketleme": "Sıcaklık, Tazelik & Paketleme",
    "Urun_Lezzet_Hijyen": "Ürün Lezzeti & Hijyen",
    "Teslimat_Hizi_Kurye": "Teslimat Hızı & Kurye",
    "Fiyat_Porsiyon_Deger": "Fiyat, Porsiyon & Değer",
    "Platform_Destek_Iade": "Platform, Destek & İade",
    "Belirsiz": "Belirsiz / Genel",
}

PLATFORM_LABELS = {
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
        "label": "İçsel / Sistemik (Şube İçi)",
        "department": "Operasyon (Grup Müdürü → Restoran Müdürü)",
        "tone": "critical",
        "rationale_summary": (
            "Şikâyet birden fazla platformda ve ardışık aylarda tutarlı biçimde tekrar ediyor; "
            "şube içi mutfak/paketleme süreçlerinden kaynaklı sistemik kök neden."
        ),
    },
    "tekil_3p_kanal": {
        "label": "Tekil 3P Kanal (Dışsal)",
        "department": "Pazarlama (E-Ticaret) / Kurumsal Ticari İlişkiler",
        "tone": "warning",
        "rationale_summary": (
            "Şikâyet oranı diğer kanallara kıyasla tek bir üçüncü parti platformda belirgin biçimde "
            "yoğunlaşıyor (yüksek ayırt edicilik); şube içi ceza yerine 3P kanal/kurye SLA eskalasyonu gerekir."
        ),
    },
    "merkez_tedarik": {
        "label": "Çoklu Şube Ortak (Merkez / Tedarik)",
        "department": "Kalite Güvence & Ürün Geliştirme (+ Fasdat Gıda)",
        "tone": "info",
        "rationale_summary": (
            "Aynı ürün/paketleme standardı şikâyeti bölgedeki tüm şubelerde eş zamanlı yüksek (yüksek uzlaşım); "
            "tekil şubeyi suçlamak yerine merkezi ambalaj, reçete veya tedarik hattı incelenmelidir."
        ),
    },
    "gecici_izleme": {
        "label": "Geçici / İzole Sıçrama (İzleme)",
        "department": "Analitik & Operasyon İzleme (İzleme Listesi)",
        "tone": "neutral",
        "rationale_summary": (
            "Ardışık dönemlerde tutarlılık görülmüyor (düşük tutarlılık). Robbins & Judge (Exhibit 6-3) "
            "Rastgelelik Hatasını önlemek için acil müdahale yerine izleme listesine alınır."
        ),
    },
}


def month_key(d_str: str) -> str:
    return d_str[:7]


def month_label_tr(ym: str) -> str:
    y, m = ym.split("-")
    return f"{MONTH_NAMES_TR[int(m)]} {y[2:]}"


def select_top3_actions(
    catalog: list[dict],
    branch_name: str,
    category: str,
    kelley_type: str,
    sub_issues: list[dict],
    products: list[dict],
    neg_count: int,
    rate_pct: float,
    dominant_platform: str | None,
) -> list[dict]:
    sub_names = {s["sub_issue"] for s in sub_issues}
    prod_names = [p["product"] for p in products[:3]]
    prod_str = ", ".join(prod_names) if prod_names else "ilgili menü kalemleri"
    top_sub = (
        sub_issues[0]["sub_issue"].replace("_", " ")
        if sub_issues
        else CATEGORY_LABELS[category].lower()
    )

    scored: list[tuple[int, dict]] = []
    for act in catalog:
        score = 0
        if category in act["target_categories"]:
            score += 40
        if kelley_type in act["target_kelley_types"]:
            score += 35
        if category in act["target_categories"] and kelley_type in act["target_kelley_types"]:
            score += 20

        aid = act["action_id"]
        if aid == "ACT-14" and any(k in s for s in sub_names for k in ("stok", "ikame", "yanlis")):
            score += 25
        if aid == "ACT-02" and any(k in s for s in sub_names for k in ("eksik", "sos", "patates", "not")):
            score += 18
        if aid == "ACT-01" and any(k in s for s in sub_names for k in ("eksik", "yanlis", "not")):
            score += 20
        if aid == "ACT-07" and (kelley_type == "tekil_3p_kanal" or any("soguk" in s or "gec" in s for s in sub_names)):
            score += 18
        if aid == "ACT-05" and any(k in s for s in sub_names for k in ("dokul", "daginik", "soguk", "bayat")):
            score += 16
        if aid == "ACT-16" and kelley_type == "gecici_izleme":
            score += 50
        if aid == "ACT-13" and kelley_type == "merkez_tedarik":
            score += 40
        if aid == "ACT-11" and kelley_type == "tekil_3p_kanal":
            score += 35

        if score > 0:
            scored.append((score, act))

    scored.sort(key=lambda x: (-x[0], x[1]["action_id"]))
    top3 = []
    for rank, (_, act) in enumerate(scored[:3], start=1):
        short_branch = branch_name.replace("Burger King - ", "")
        plat_note = (
            f" Özellikle {PLATFORM_LABELS.get(dominant_platform, dominant_platform)} kanalındaki"
            if kelley_type == "tekil_3p_kanal" and dominant_platform
            else " Tüm dijital kanallarda gözlenen"
        )
        context_note = (
            f"{short_branch} şubesindeki {neg_count} olumsuz kayıt (%{rate_pct:.1f}) ve "
            f"baskın '{top_sub}' ({prod_str}) kanıtları doğrultusunda seçildi.{plat_note} "
            f"soruna doğrudan yanıt verir."
        )
        top3.append(
            {
                "rank": rank,
                "action_id": act["action_id"],
                "title": act["title"],
                "short_label": act["short_label"],
                "department": act["department"],
                "implementation_horizon": act["implementation_horizon"],
                "description": act["description"],
                "operational_steps": act["operational_steps"],
                "source_citation": act["source_citation"],
                "evidence_note": act["evidence_note"],
                "branch_context_note": context_note,
            }
        )
    return top3


def main() -> None:
    analyzed = json.loads(ANALYZED_PATH.read_text(encoding="utf-8"))
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    metrics = (
        json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        if METRICS_PATH.exists()
        else {"status": "pending_gold_labels", "gold_sample_size": 0}
    )

    reviews: list[dict] = analyzed["reviews"]
    branches = sorted({r["branch_name"] for r in reviews})
    platforms = ["yemeksepeti", "trendyol", "migros"]

    # Last 8 active months (e.g. 2026-04 .. 2026-11)
    all_months = sorted({month_key(r["date"]) for r in reviews})
    active_months = all_months[-8:]
    active_month_set = set(active_months)

    # Branch summaries & category rates
    branch_summaries = []
    branch_cat_rates: dict[str, dict[str, float]] = defaultdict(dict)
    branch_cat_counts: dict[str, dict[str, int]] = defaultdict(dict)

    for b in branches:
        b_revs = [r for r in reviews if r["branch_name"] == b]
        n = len(b_revs)
        avg_r = round(sum(r["rating"] for r in b_revs) / n, 2) if n else 0.0
        neg_revs = sum(1 for r in b_revs if any(a["sentiment"] == "negative" for a in r["aspects"]))
        high_sev = sum(1 for r in b_revs if r["severity_flag"] == "high")

        plat_stats = {}
        for p in platforms:
            p_revs = [r for r in b_revs if r["platform"] == p]
            pn = len(p_revs)
            p_neg = sum(1 for r in p_revs if any(a["sentiment"] == "negative" for a in r["aspects"]))
            plat_stats[p] = {
                "count": pn,
                "avg_rating": round(sum(r["rating"] for r in p_revs) / pn, 2) if pn else 0.0,
                "negative_rate_pct": round((p_neg / pn) * 100, 1) if pn else 0.0,
            }

        # Historical self-baseline (average monthly negative rate across active months with n>=5)
        m_rates = []
        for ym in active_months:
            mr = [r for r in b_revs if month_key(r["date"]) == ym]
            if len(mr) >= 5:
                m_neg = sum(1 for r in mr if any(a["sentiment"] == "negative" for a in r["aspects"]))
                m_rates.append((m_neg / len(mr)) * 100.0)
        self_baseline = round(statistics.mean(m_rates), 1) if m_rates else round((neg_revs / n) * 100, 1)

        branch_summaries.append(
            {
                "branch_name": b,
                "short_name": b.replace("Burger King - ", ""),
                "total_reviews": n,
                "avg_rating": avg_r,
                "negative_reviews": neg_revs,
                "negative_rate_pct": round((neg_revs / n) * 100, 1) if n else 0.0,
                "self_baseline_pct": self_baseline,
                "high_severity_count": high_sev,
                "platforms": plat_stats,
            }
        )

        for cat in OPERATIONAL_CATEGORIES:
            neg_c = sum(
                1
                for r in b_revs
                if any(a["category"] == cat and a["sentiment"] == "negative" for a in r["aspects"])
            )
            branch_cat_rates[b][cat] = round((neg_c / n) * 100, 1) if n else 0.0
            branch_cat_counts[b][cat] = neg_c

    # Regional peer baseline mean per category
    region_cat_means: dict[str, float] = {}
    for cat in OPERATIONAL_CATEGORIES:
        region_cat_means[cat] = round(
            sum(branch_cat_rates[b][cat] for b in branches) / len(branches), 1
        )

    # Heatmap cells with Peer-Baseline Anomaly Classification
    PEER_ANOMALY_DELTA = 4.0
    CHRONIC_REGION_FLOOR = 25.0
    heatmap = []
    for b in branches:
        b_revs = [r for r in reviews if r["branch_name"] == b]
        n = len(b_revs)
        for cat in OPERATIONAL_CATEGORIES:
            neg_revs_cat = [
                r
                for r in b_revs
                if any(a["category"] == cat and a["sentiment"] == "negative" for a in r["aspects"])
            ]
            pos_c = sum(
                1
                for r in b_revs
                if any(a["category"] == cat and a["sentiment"] == "positive" for a in r["aspects"])
            )
            neg_c = len(neg_revs_cat)
            rate = round((neg_c / n) * 100, 1) if n else 0.0
            reg_mean = region_cat_means[cat]
            delta = round(rate - reg_mean, 1)

            if delta >= PEER_ANOMALY_DELTA:
                anomaly_status = "anomaly"
            elif reg_mean >= CHRONIC_REGION_FLOOR:
                anomaly_status = "chronic_region"
            else:
                anomaly_status = "normal"

            sub_counter = Counter()
            prod_counter = Counter()
            for r in neg_revs_cat:
                for a in r["aspects"]:
                    if a["category"] == cat and a["sentiment"] == "negative":
                        sub_counter[a["sub_issue"]] += 1
                for pr in r.get("mentioned_products", []):
                    prod_counter[pr] += 1

            heatmap.append(
                {
                    "branch_name": b,
                    "short_branch": b.replace("Burger King - ", ""),
                    "category": cat,
                    "category_label": CATEGORY_LABELS[cat],
                    "negative_count": neg_c,
                    "positive_count": pos_c,
                    "branch_total": n,
                    "complaint_rate_pct": rate,
                    "region_mean_pct": reg_mean,
                    "delta_from_region": delta,
                    "anomaly_status": anomaly_status,
                    "top_sub_issues": [
                        {"sub_issue": k, "count": v} for k, v in sub_counter.most_common(4)
                    ],
                    "top_products": [
                        {"product": k, "count": v} for k, v in prod_counter.most_common(4)
                    ],
                }
            )

    # Monthly normalized trends with Branch Self-Baseline Anomaly Flag (+10 pp over branch's own mean)
    branch_baseline_map = {bs["branch_name"]: bs["self_baseline_pct"] for bs in branch_summaries}
    overall_monthly_rates = []
    for ym in active_months:
        all_m = [r for r in reviews if month_key(r["date"]) == ym]
        if all_m:
            neg_m = sum(1 for r in all_m if any(a["sentiment"] == "negative" for a in r["aspects"]))
            overall_monthly_rates.append((neg_m / len(all_m)) * 100.0)
    region_monthly_baseline = round(statistics.mean(overall_monthly_rates), 1) if overall_monthly_rates else 75.0
    SELF_SPIKE_DELTA = 10.0

    monthly_trends = []
    for ym in active_months:
        all_m = [r for r in reviews if month_key(r["date"]) == ym]
        all_m_neg = sum(1 for r in all_m if any(a["sentiment"] == "negative" for a in r["aspects"]))
        entry = {
            "month": ym,
            "label": month_label_tr(ym),
            "region_baseline_pct": region_monthly_baseline,
            "overall_total": len(all_m),
            "overall_negative": all_m_neg,
            "overall_rate_pct": round((all_m_neg / len(all_m)) * 100, 1) if all_m else 0.0,
            "branches": {},
        }
        for b in branches:
            bm = [r for r in all_m if r["branch_name"] == b]
            bmn = sum(1 for r in bm if any(a["sentiment"] == "negative" for a in r["aspects"]))
            rate = round((bmn / len(bm)) * 100, 1) if bm else 0.0
            base = branch_baseline_map[b]
            delta = round(rate - base, 1)
            cat_rates = {}
            for cat in OPERATIONAL_CATEGORIES:
                c_neg = sum(
                    1
                    for r in bm
                    if any(a["category"] == cat and a["sentiment"] == "negative" for a in r["aspects"])
                )
                cat_rates[cat] = round((c_neg / len(bm)) * 100, 1) if bm else 0.0
            entry["branches"][b] = {
                "total": len(bm),
                "negative": bmn,
                "complaint_rate_pct": rate,
                "self_baseline_pct": base,
                "delta_from_baseline": delta,
                "is_anomaly": len(bm) >= 5 and delta >= SELF_SPIKE_DELTA,
                "category_rates": cat_rates,
            }
        monthly_trends.append(entry)

    # Kelley Cross-Diagnosis (Rule-Based over Branch x Platform x Month)
    diagnoses = []
    for b in branches:
        b_revs = [r for r in reviews if r["branch_name"] == b]
        bn = len(b_revs)
        for cat in OPERATIONAL_CATEGORIES:
            neg_revs_cat = [
                r
                for r in b_revs
                if any(a["category"] == cat and a["sentiment"] == "negative" for a in r["aspects"])
            ]
            neg_c = len(neg_revs_cat)
            rate = round((neg_c / bn) * 100, 1) if bn else 0.0
            if neg_c < 4:
                continue

            reg_mean = region_cat_means[cat]
            delta_reg = round(rate - reg_mean, 1)

            # 1. Consensus (Uzlasim): Is this issue simultaneously elevated across >=2/3 branches?
            elevated_branches = [
                ob for ob in branches if branch_cat_rates[ob][cat] >= 15.0 and branch_cat_counts[ob][cat] >= 5
            ]
            min_branch_rate = min(branch_cat_rates[ob][cat] for ob in branches)
            consensus_high = len(elevated_branches) >= 2 and min_branch_rate >= 12.0
            consensus_level = "high" if consensus_high else "low"
            consensus_detail = (
                f"Bölgedeki {len(elevated_branches)}/{len(branches)} şubede eşik üstü "
                f"(bölge ort. %{reg_mean:.1f}, bu şube farkı {delta_reg:+.1f} puan)."
            )

            # 2. Distinctiveness (Ayirt Edicilik - Platform): Concentrated on 1 3P platform vs spread?
            plat_breakdown = {}
            active_plat_rates = []
            for p in platforms:
                p_all = [r for r in b_revs if r["platform"] == p]
                p_neg = [r for r in neg_revs_cat if r["platform"] == p]
                p_rate = round((len(p_neg) / len(p_all)) * 100, 1) if p_all else 0.0
                plat_breakdown[p] = {
                    "total": len(p_all),
                    "negative": len(p_neg),
                    "rate_pct": p_rate,
                }
                if len(p_all) >= 10:
                    active_plat_rates.append((p, p_rate, len(p_neg)))

            active_plat_rates.sort(key=lambda x: -x[1])
            dominant_platform = active_plat_rates[0][0] if active_plat_rates else None
            if len(active_plat_rates) >= 2:
                _, top_r, top_n = active_plat_rates[0]
                _, sec_r, _ = active_plat_rates[1]
                share_top = top_n / neg_c if neg_c else 0.0
                distinctiveness_high = (top_r >= 10.0 and (sec_r == 0 or top_r >= 2.2 * sec_r)) or (
                    share_top >= 0.85 and sec_r < 8.0
                )
            else:
                distinctiveness_high = False

            distinctiveness_level = "high" if distinctiveness_high else "low"
            if distinctiveness_high and dominant_platform:
                distinctiveness_detail = (
                    f"Şikâyet ağırlıklı olarak {PLATFORM_LABELS[dominant_platform]} kanalında "
                    f"(%{plat_breakdown[dominant_platform]['rate_pct']:.1f}) yoğunlaşıyor; diğer kanallarda belirgin düşük."
                )
            else:
                plat_str = ", ".join(
                    f"{PLATFORM_LABELS[p]} %{plat_breakdown[p]['rate_pct']:.0f}"
                    for p in platforms
                    if plat_breakdown[p]["total"] > 0
                )
                distinctiveness_detail = f"Birden fazla dijital kanalda ortak görülüyor ({plat_str})."

            # 3. Consistency (Tutarlilik - Recent 4-Month Operational Window): Consecutive active months?
            recent_4m = active_months[-4:]
            m_counts = Counter(month_key(r["date"]) for r in neg_revs_cat if month_key(r["date"]) in set(recent_4m))
            meaningful_months = [ym for ym in recent_4m if m_counts[ym] >= 2]
            max_consec = 0
            cur_consec = 0
            for ym in recent_4m:
                if m_counts[ym] >= 2:
                    cur_consec += 1
                    max_consec = max(max_consec, cur_consec)
                else:
                    cur_consec = 0

            consistency_high = max_consec >= 2 or len(meaningful_months) >= 3
            consistency_level = "high" if consistency_high else "low"
            monthly_seq = ", ".join(f"{month_label_tr(ym).split()[0]}:{m_counts[ym]}" for ym in recent_4m)
            consistency_detail = (
                f"Son 4 ayda {len(meaningful_months)} ayda (en fazla {max_consec} ardışık ay) sürekli tekrar ({monthly_seq})."
                if consistency_high
                else f"Son 4 ayda ardışık tekrar yok ({monthly_seq}); tekil/dönemsel sıçrama görünümü."
            )

            # Kelley Routing Decision
            if not consistency_high:
                kelley_type = "gecici_izleme"
            elif distinctiveness_high and cat in ("Teslimat_Hizi_Kurye", "Platform_Destek_Iade", "Sicaklik_Tazelik_Paketleme"):
                kelley_type = "tekil_3p_kanal"
            elif distinctiveness_high and rate < 25.0:
                kelley_type = "tekil_3p_kanal"
            elif consensus_high and cat in ("Urun_Lezzet_Hijyen", "Sicaklik_Tazelik_Paketleme", "Fiyat_Porsiyon_Deger") and delta_reg < PEER_ANOMALY_DELTA:
                kelley_type = "merkez_tedarik"
            else:
                kelley_type = "ic_sistemik"

            # Priority anomaly flag for cleaner sorting & UI focus
            if delta_reg >= PEER_ANOMALY_DELTA:
                anomaly_status = "anomaly"
            elif reg_mean >= CHRONIC_REGION_FLOOR:
                anomaly_status = "chronic_region"
            else:
                anomaly_status = "normal"

            sub_counter = Counter()
            prod_counter = Counter()
            for r in neg_revs_cat:
                for a in r["aspects"]:
                    if a["category"] == cat and a["sentiment"] == "negative":
                        sub_counter[a["sub_issue"]] += 1
                for pr in r.get("mentioned_products", []):
                    prod_counter[pr] += 1

            top_subs = [{"sub_issue": k, "count": v} for k, v in sub_counter.most_common(4)]
            top_prods = [{"product": k, "count": v} for k, v in prod_counter.most_common(4)]

            sev_rank = {"high": 0, "medium": 1, "low": 2}
            ev_revs = sorted(
                neg_revs_cat,
                key=lambda r: (sev_rank.get(r["severity_flag"], 2), -int(r["date"].replace("-", ""))),
            )
            evidence_ids = [r["review_id"] for r in ev_revs[:12]]

            top3 = select_top3_actions(
                catalog=catalog,
                branch_name=b,
                category=cat,
                kelley_type=kelley_type,
                sub_issues=top_subs,
                products=top_prods,
                neg_count=neg_c,
                rate_pct=rate,
                dominant_platform=dominant_platform,
            )

            meta = KELLEY_META[kelley_type]
            diagnoses.append(
                {
                    "diagnosis_id": f"DIAG-{b.split(' - ')[-1].upper().replace(' ', '_')}-{cat[:6].upper()}",
                    "branch_name": b,
                    "short_branch": b.replace("Burger King - ", ""),
                    "category": cat,
                    "category_label": CATEGORY_LABELS[cat],
                    "negative_count": neg_c,
                    "complaint_rate_pct": rate,
                    "region_mean_pct": reg_mean,
                    "delta_from_region": delta_reg,
                    "anomaly_status": anomaly_status,
                    "kelley_type": kelley_type,
                    "kelley_label": meta["label"],
                    "department": meta["department"],
                    "tone": meta["tone"],
                    "rationale_summary": meta["rationale_summary"],
                    "kelley_criteria": {
                        "consensus": {"level": consensus_level, "detail": consensus_detail},
                        "distinctiveness": {"level": distinctiveness_level, "detail": distinctiveness_detail},
                        "consistency": {"level": consistency_level, "detail": consistency_detail},
                    },
                    "platform_breakdown": plat_breakdown,
                    "top_sub_issues": top_subs,
                    "top_products": top_prods,
                    "evidence_review_ids": evidence_ids,
                    "top3_actions": top3,
                }
            )

    # Sort: true peer anomalies first, then chronic region, then normal
    status_order = {"anomaly": 0, "chronic_region": 1, "normal": 2}
    diagnoses.sort(key=lambda d: (status_order[d["anomaly_status"]], -d["delta_from_region"], -d["negative_count"]))

    crm_queue = [
        r["review_id"]
        for r in sorted(
            [r for r in reviews if r["severity_flag"] == "high"],
            key=lambda r: r["date"],
            reverse=True,
        )
    ]

    total_revs = len(reviews)
    total_neg = sum(1 for r in reviews if any(a["sentiment"] == "negative" for a in r["aspects"]))
    total_pos = sum(1 for r in reviews if any(a["sentiment"] == "positive" for a in r["aspects"]))
    overall_avg = round(sum(r["rating"] for r in reviews) / total_revs, 2) if total_revs else 0.0

    region_categories = []
    for cat in OPERATIONAL_CATEGORIES:
        nc = sum(1 for r in reviews if any(a["category"] == cat and a["sentiment"] == "negative" for a in r["aspects"]))
        pc = sum(1 for r in reviews if any(a["category"] == cat and a["sentiment"] == "positive" for a in r["aspects"]))
        region_categories.append(
            {
                "category": cat,
                "label": CATEGORY_LABELS[cat],
                "negative_count": nc,
                "positive_count": pc,
                "region_mean_pct": region_cat_means[cat],
                "complaint_rate_pct": round((nc / total_revs) * 100, 1) if total_revs else 0.0,
            }
        )
    region_categories.sort(key=lambda x: -x["negative_count"])

    bundle = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "organization": {
            "brand": "Burger King (TAB Gıda)",
            "region_label": "Ankara Çankaya Bölgesi (3 Pilot Şube)",
            "scale_note": "TAB Gıda 2025 Faaliyet Raporu: 2.030 restoran (830 Burger King) · 5 dijital kanal",
        },
        "baseline_rules": {
            "peer_anomaly_delta_pp": PEER_ANOMALY_DELTA,
            "chronic_region_floor_pct": CHRONIC_REGION_FLOOR,
            "self_spike_delta_pp": SELF_SPIKE_DELTA,
            "time_granularity": "Aylık (Son 8 Ay · Nis–Kas 2026)",
        },
        "overview": {
            "total_reviews": total_revs,
            "branch_count": len(branches),
            "platform_count": len(platforms),
            "avg_rating": overall_avg,
            "negative_reviews": total_neg,
            "negative_rate_pct": round((total_neg / total_revs) * 100, 1) if total_revs else 0.0,
            "positive_reviews": total_pos,
            "high_severity_count": len(crm_queue),
            "anomaly_cell_count": sum(1 for h in heatmap if h["anomaly_status"] == "anomaly"),
            "date_min": min(r["date"] for r in reviews),
            "date_max": max(r["date"] for r in reviews),
        },
        "branches": branch_summaries,
        "region_categories": region_categories,
        "heatmap": heatmap,
        "monthly_trends": monthly_trends,
        "diagnoses": diagnoses,
        "crm_high_severity_ids": crm_queue[:40],
        "action_catalog": catalog,
        "evaluation_metrics": metrics,
        "reviews": reviews,
    }

    OUT_BUNDLE.parent.mkdir(parents=True, exist_ok=True)
    OUT_BUNDLE.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
    print(f"[OK] Built {OUT_BUNDLE} ({OUT_BUNDLE.stat().st_size / 1024:.1f} KB)")
    print(f"  Heatmap status counts: {dict(Counter(h['anomaly_status'] for h in heatmap))}")
    print(f"  Kelley routing counts: {dict(Counter(d['kelley_type'] for d in diagnoses))}")
    print("  Top priority diagnoses:")
    for d in diagnoses[:8]:
        print(
            f"    [{d['anomaly_status']:14s}] {d['short_branch']:16s} | {d['category']:26s} "
            f"| %{d['complaint_rate_pct']:4.1f} (ort %{d['region_mean_pct']:4.1f}, {d['delta_from_region']:+5.1f}p) -> {d['kelley_type']}"
        )


if __name__ == "__main__":
    main()
