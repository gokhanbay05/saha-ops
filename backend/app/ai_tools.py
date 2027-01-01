from __future__ import annotations

from collections import Counter, defaultdict
from typing import Any

from sqlalchemy.orm import Session, joinedload

from app.analytics import (
    CATEGORY_META,
    PLATFORM_META,
    compute_branch_diagnosis,
    compute_issues_overview,
    get_or_create_rules,
    month_label_tr,
)
from app.models import (
    ActionCase,
    Branch,
    BranchOperationalMetric,
    Review,
    ReviewAspect,
    SimulationCalibration,
    SimulationRun,
)
from app.simulation_engine import (
    INTERVENTION_TYPE_LABELS,
    VERDICT_LABELS,
    ensure_initial_calibrations,
)

# Tool metadata (Turkish labels for XAI research trace in UI)
TOOL_LABELS_TR: dict[str, str] = {
    "get_branch_full_profile": "Şube Tam Profili & 8 Aylık Telemetri",
    "compare_with_benchmark_branches": "Rol Model & Bölge Kıyaslaması",
    "search_reviews": "Yorum Arşivi Arama (SQL-RAG)",
    "get_branch_action_history": "Geçmiş Aksiyonlar & Saha Notları",
    "get_region_cross_analysis": "Bölge Çapraz Regresyon & İstatistik",
    "get_simulation_and_calibration_insights": "Simülasyon Kalibrasyonu & Geçmiş Başarı Oranları",
}

GEMINI_TOOL_DECLARATIONS: list[dict[str, Any]] = [
    {
        "type": "function",
        "name": "get_branch_full_profile",
        "description": (
            "Verilen şubenin 6 sorun kategorisindeki tüm şikâyet oranlarını, bölge farklarını, "
            "Kelley teşhislerini ve son 8 ayın ay ay personel sayısı, günlük sipariş, personel yükü, "
            "hazırlık süresi (dk), kurye sayısı ve aylık şikâyet sayısını getirir."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "branch_id": {
                    "type": "integer",
                    "description": "İncelenecek şubenin veritabanı ID'si.",
                }
            },
            "required": ["branch_id"],
        },
    },
    {
        "type": "function",
        "name": "compare_with_benchmark_branches",
        "description": (
            "Seçili sorun kategorisinde bölgedeki tüm aktif şubeleri sıralar; en iyi çalışan 3 rol model şubeyi, "
            "en sorunlu 3 şubeyi ve hedef şubenin sıralamasını çalışan yükü, hazırlık süresi ve şube tipiyle kıyaslar."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "category": {
                    "type": "string",
                    "description": (
                        "Kategori kodu: Siparis_Dogrulugu_Eksik, Sicaklik_Tazelik_Paketleme, "
                        "Teslimat_Hizi_Kurye, Urun_Lezzet_Hijyen, Fiyat_Porsiyon_Deger, Platform_Destek_Iade"
                    ),
                },
                "target_branch_id": {
                    "type": "integer",
                    "description": "Kıyaslanacak hedef şubenin ID'si.",
                },
            },
            "required": ["category", "target_branch_id"],
        },
    },
    {
        "type": "function",
        "name": "search_reviews",
        "description": (
            "Çalışma alanındaki müşteri yorumları arşivinde şube, kategori, anahtar kelime (ör. 'içecek', 'sos', 'not', "
            "'soğuk', 'kurye', 'patates'), platform veya duygu (negative/positive) filtresiyle gerçek müşteri "
            "yorumlarını ve toplam eşleşme sayısını arar. Rol model şubelerin olumlu yorumlarını okumak için "
            "sentiment='positive' kullanılabilir."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "branch_id": {
                    "type": ["integer", "null"],
                    "description": "Şube ID'si; tüm bölgede aramak için null verilebilir.",
                },
                "category": {
                    "type": ["string", "null"],
                    "description": "İsteğe bağlı kategori kodu (null ise tüm kategoriler).",
                },
                "keyword": {
                    "type": ["string", "null"],
                    "description": "İsteğe bağlı arama kelimesi (yorum metni, alt-sorun veya ürün adında arar).",
                },
                "platform": {
                    "type": ["string", "null"],
                    "description": "İsteğe bağlı platform: yemeksepeti, trendyol veya migros.",
                },
                "sentiment": {
                    "type": "string",
                    "enum": ["negative", "positive"],
                    "description": "Yorum duygusu (varsayılan: negative).",
                },
                "limit": {
                    "type": "integer",
                    "description": "Döndürülecek maksimum yorum adedi (en fazla 15, varsayılan 10).",
                },
            },
            "required": [],
        },
    },
    {
        "type": "function",
        "name": "get_branch_action_history",
        "description": (
            "Verilen şubede daha önce açılmış, devam eden veya kapanmış aksiyon süreçlerini ve "
            "Şube Müdürünün sahadan yazdığı geri bildirim/revizyon notlarını getirir."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "branch_id": {
                    "type": "integer",
                    "description": "Şube ID'si.",
                }
            },
            "required": ["branch_id"],
        },
    },
    {
        "type": "function",
        "name": "get_region_cross_analysis",
        "description": (
            "Bölgedeki aktif şubeler üzerinde seçili operasyon metriği (personel yükü, hazırlık süresi, günlük sipariş "
            "veya kurye sayısı) ile şikâyet oranı arasındaki istatistiksel regresyonu (r, R²) ve bölge alt-sorun özetini getirir."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "category": {
                    "type": "string",
                    "description": "Kategori kodu.",
                },
                "target_branch_id": {
                    "type": "integer",
                    "description": "Odaklanılan şube ID'si.",
                },
                "x_metric": {
                    "type": "string",
                    "enum": ["orders_per_staff", "avg_prep_minutes", "daily_orders", "courier_count"],
                    "description": "Test edilecek operasyonel değişken.",
                },
            },
            "required": ["category", "target_branch_id", "x_metric"],
        },
    },
    {
        "type": "function",
        "name": "get_simulation_and_calibration_insights",
        "description": (
            "Seçili sorun kategorisi (ve isteğe bağlı şube) için geçmişte doğrulanmış aksiyonların gerçek "
            "başarı oranlarını, Bayesian etki kalibrasyon çarpanını, model güven skorunu, ortalama tahmin "
            "hatasını ve Tahmin vs. Gerçekleşen saha derslerini getirir."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "category": {
                    "type": "string",
                    "description": "Kategori kodu.",
                },
                "branch_id": {
                    "type": ["integer", "null"],
                    "description": "İsteğe bağlı hedef şube ID'si.",
                },
            },
            "required": ["category"],
        },
    },
]


def _tool_get_branch_full_profile(db: Session, branch_id: int) -> tuple[dict[str, Any], str]:
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        return {"error": f"Şube bulunamadı (id={branch_id})"}, "Şube bulunamadı"

    overview = compute_issues_overview(db, selected_category="ALL", region_id=branch.region_id)
    target_row = next((r for r in overview["table_rows"] if r["branch_id"] == branch_id), None)

    metrics = (
        db.query(BranchOperationalMetric)
        .filter(BranchOperationalMetric.branch_id == branch_id)
        .order_by(BranchOperationalMetric.month_key.asc())
        .all()
    )
    reviews = (
        db.query(Review)
        .options(joinedload(Review.aspects))
        .filter(Review.branch_id == branch_id)
        .all()
    )
    monthly_review_stats: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "neg_reviews": 0})
    platform_counts: Counter[str] = Counter()
    for rev in reviews:
        platform_counts[rev.platform] += 1
        monthly_review_stats[rev.month_key]["total"] += 1
        if any(a.sentiment == "negative" for a in rev.aspects):
            monthly_review_stats[rev.month_key]["neg_reviews"] += 1

    monthly_series = []
    for m in metrics:
        mr = monthly_review_stats.get(m.month_key, {"total": 0, "neg_reviews": 0})
        ops = round(m.daily_orders / m.staff_count, 1) if m.staff_count else 0.0
        monthly_series.append(
            {
                "ay": month_label_tr(m.month_key),
                "month_key": m.month_key,
                "calisan": m.staff_count,
                "gunluk_siparis": m.daily_orders,
                "siparis_basi_calisan": ops,
                "hazirlik_dk": m.avg_prep_minutes,
                "kurye": m.courier_count,
                "aylik_yorum": mr["total"],
                "olumsuz_yorum": mr["neg_reviews"],
            }
        )

    categories_summary = {}
    if target_row:
        for cat_key, cell in target_row.get("categories", {}).items():
            categories_summary[CATEGORY_META.get(cat_key, {}).get("label", cat_key)] = {
                "category_code": cat_key,
                "oran_pct": cell["rate_pct"],
                "bolge_farki_puan": cell["delta_pp"],
                "durum": cell["status"],
            }

    result = {
        "sube": {
            "id": branch.id,
            "ad": branch.short_name,
            "tam_ad": branch.name,
            "tip": branch.branch_type,
            "adres": branch.address,
            "toplam_yorum": len(reviews),
            "platform_dagilimi": {
                PLATFORM_META.get(k, k): v for k, v in platform_counts.items()
            },
        },
        "tum_kategoriler": categories_summary,
        "son_8_ay_telemetri": monthly_series,
    }
    summary = f"{branch.short_name}: 6 kategori + {len(monthly_series)} aylık operasyon verisi okundu"
    return result, summary


def _tool_compare_with_benchmark_branches(
    db: Session, category: str, target_branch_id: int
) -> tuple[dict[str, Any], str]:
    valid_cat = category if category in CATEGORY_META else "Siparis_Dogrulugu_Eksik"
    branch = db.query(Branch).filter(Branch.id == target_branch_id).first()
    region_id = branch.region_id if branch else None

    overview = compute_issues_overview(db, selected_category=valid_cat, region_id=region_id)
    rows = sorted(overview["table_rows"], key=lambda r: r["issue_rate_pct"])

    # Latest daily_orders per branch directly from operational telemetry
    latest_orders: dict[int, int] = {}
    for m in (
        db.query(BranchOperationalMetric)
        .order_by(BranchOperationalMetric.month_key.desc())
        .all()
    ):
        if m.branch_id not in latest_orders:
            latest_orders[m.branch_id] = m.daily_orders

    def _pack(r: dict[str, Any], rank_best: int) -> dict[str, Any]:
        return {
            "sira_en_iyiden": rank_best,
            "branch_id": r["branch_id"],
            "sube": r["short_name"],
            "tip": r["branch_type"],
            "sikayet_orani_pct": r["issue_rate_pct"],
            "bolge_farki_puan": r["delta_pp"],
            "durum": r["status"],
            "kok_neden": r["kelley_label"],
            "calisan": r.get("staff_count"),
            "gunluk_siparis": latest_orders.get(r["branch_id"]),
            "siparis_basi_calisan": r.get("orders_per_staff"),
            "hazirlik_dk": r.get("avg_prep_minutes"),
            "ortalama_puan": r.get("avg_rating"),
            "toplam_yorum": r.get("total_reviews"),
        }

    best_3 = [_pack(r, idx + 1) for idx, r in enumerate(rows[:3])]
    worst_3 = [_pack(r, len(rows) - idx) for idx, r in enumerate(reversed(rows[-3:]))]
    target_packed = None
    for idx, r in enumerate(rows):
        if r["branch_id"] == target_branch_id:
            target_packed = _pack(r, idx + 1)
            break

    role_model_avg_rate = round(sum(b["sikayet_orani_pct"] for b in best_3) / len(best_3), 1) if best_3 else 0.0
    role_model_avg_ops = round(sum(b["siparis_basi_calisan"] for b in best_3) / len(best_3), 1) if best_3 else 0.0
    role_model_avg_prep = round(sum(b["hazirlik_dk"] for b in best_3) / len(best_3), 1) if best_3 else 0.0

    result = {
        "kategori": CATEGORY_META[valid_cat]["label"],
        "toplam_sube": len(rows),
        "bolge_ortalamasi_pct": overview["kpis"]["region_avg_pct"],
        "hedef_sube": target_packed,
        "rol_model_en_iyi_3": best_3,
        "en_sorunlu_3": worst_3,
        "rol_model_ortalamasi": {
            "sikayet_orani_pct": role_model_avg_rate,
            "siparis_basi_calisan": role_model_avg_ops,
            "hazirlik_dk": role_model_avg_prep,
        },
    }
    best_names = ", ".join(b["sube"] for b in best_3)
    summary = f"{len(rows)} şube kıyaslandı · Rol modeller: {best_names} (ort. %{role_model_avg_rate})"
    return result, summary


def _tool_search_reviews(
    db: Session,
    branch_id: int | None = None,
    category: str | None = None,
    keyword: str | None = None,
    platform: str | None = None,
    sentiment: str = "negative",
    limit: int = 10,
) -> tuple[dict[str, Any], str]:
    capped_limit = max(1, min(int(limit or 10), 15))
    q = (
        db.query(Review, ReviewAspect, Branch)
        .join(ReviewAspect, ReviewAspect.review_id == Review.id)
        .join(Branch, Branch.id == Review.branch_id)
    )
    if branch_id is not None:
        q = q.filter(Review.branch_id == branch_id)
    if category and category in CATEGORY_META:
        q = q.filter(ReviewAspect.category == category)
    if platform and platform in PLATFORM_META:
        q = q.filter(Review.platform == platform)
    if sentiment in ("negative", "positive"):
        q = q.filter(ReviewAspect.sentiment == sentiment)

    rows = q.order_by(Review.review_date.desc(), Review.id.desc()).all()

    # Positive ABSA aspects are often stored under general satisfaction rather than a complaint category
    broadened_positive = False
    if sentiment == "positive" and category and len(rows) == 0:
        q_broad = (
            db.query(Review, ReviewAspect, Branch)
            .join(ReviewAspect, ReviewAspect.review_id == Review.id)
            .join(Branch, Branch.id == Review.branch_id)
            .filter(ReviewAspect.sentiment == "positive")
        )
        if branch_id is not None:
            q_broad = q_broad.filter(Review.branch_id == branch_id)
        if platform and platform in PLATFORM_META:
            q_broad = q_broad.filter(Review.platform == platform)
        rows = q_broad.order_by(Review.review_date.desc(), Review.id.desc()).all()
        broadened_positive = True

    kw = (keyword or "").strip().lower()
    filtered = []
    for rev, asp, br in rows:
        if kw:
            haystack = " ".join(
                [
                    rev.text or "",
                    asp.sub_issue or "",
                    asp.rationale_quote or "",
                    rev.mentioned_products_json or "",
                ]
            ).lower()
            if kw not in haystack:
                continue
        filtered.append((rev, asp, br))

    # Count sub-issue frequency across all matching rows
    sub_counts = Counter(asp.sub_issue for _, asp, _ in filtered if asp.sub_issue)
    platform_counts = Counter(PLATFORM_META.get(rev.platform, rev.platform) for rev, _, _ in filtered)

    samples = []
    seen_review_ids: set[int] = set()
    for rev, asp, br in filtered:
        if rev.id in seen_review_ids:
            continue
        seen_review_ids.add(rev.id)
        samples.append(
            {
                "kod": rev.review_code,
                "sube": br.short_name,
                "tarih": rev.review_date,
                "platform": PLATFORM_META.get(rev.platform, rev.platform),
                "puan": rev.rating,
                "alt_sorun": asp.sub_issue,
                "kanit_alinti": asp.rationale_quote,
                "yorum": rev.text[:260],
            }
        )
        if len(samples) >= capped_limit:
            break

    result = {
        "toplam_eslesme": len(filtered),
        "alt_sorun_dagilimi": [{"alt_sorun": k, "adet": v} for k, v in sub_counts.most_common(6)],
        "platform_dagilimi": dict(platform_counts),
        "ornek_yorumlar": samples,
    }
    if broadened_positive:
        result["not"] = "Olumlu değerlendirmeler genel şube memnuniyeti altında tutulduğu için şubenin genel olumlu yorumları getirildi."
    kw_part = f" '{kw}'" if kw else ""
    plat_part = f" [{platform}]" if platform else ""
    scope_part = " (genel)" if broadened_positive else ""
    summary = f"{len(filtered)} eşleşen {sentiment}{scope_part} yorum{kw_part}{plat_part} · {len(samples)} örnek okundu"
    return result, summary


def _tool_get_branch_action_history(db: Session, branch_id: int) -> tuple[dict[str, Any], str]:
    cases = (
        db.query(ActionCase)
        .options(joinedload(ActionCase.logs))
        .filter(ActionCase.branch_id == branch_id)
        .order_by(ActionCase.updated_at.desc())
        .all()
    )
    items = []
    for c in cases:
        items.append(
            {
                "kod": c.case_code,
                "kategori": CATEGORY_META.get(c.category, {}).get("label", c.category),
                "baslik": c.title,
                "durum": c.status,
                "adim": c.current_step,
                "baslangic_orani_pct": c.baseline_rate_pct,
                "hedef_orani_pct": c.target_rate_pct,
                "aksiyon_plani": c.action_plan,
                "saha_ve_onay_notlari": [
                    {
                        "adim": lg.step_number,
                        "islem": lg.action_type,
                        "kisi": lg.actor.full_name if lg.actor else "",
                        "rol": lg.actor.role if lg.actor else "",
                        "not": lg.note,
                        "tarih": lg.created_at.strftime("%Y-%m-%d") if lg.created_at else "",
                    }
                    for lg in c.logs
                    if lg.note
                ],
            }
        )
    result = {"toplam_surec": len(items), "surecler": items}
    summary = (
        f"{len(items)} aksiyon süreci ve saha geri bildirim notu incelendi"
        if items
        else "Bu şube için kayıtlı geçmiş aksiyon süreci yok"
    )
    return result, summary


def _tool_get_region_cross_analysis(
    db: Session, category: str, target_branch_id: int, x_metric: str = "orders_per_staff"
) -> tuple[dict[str, Any], str]:
    valid_cat = category if category in CATEGORY_META else "Siparis_Dogrulugu_Eksik"
    valid_metric = (
        x_metric
        if x_metric in ("orders_per_staff", "avg_prep_minutes", "daily_orders", "courier_count")
        else "orders_per_staff"
    )
    diag = compute_branch_diagnosis(
        db, branch_id=target_branch_id, category=valid_cat, x_metric=valid_metric
    )
    cross = diag["cross_analysis"]
    reg = cross.get("branch_regression") or cross.get("regression") or {}
    rules = get_or_create_rules(db)
    result = {
        "kategori": diag["selected_category_label"],
        "metrik": cross["x_metric_meta"]["label"],
        "sube_bazli_regresyon": {
            "n_sube": reg.get("n", 0),
            "r": reg.get("r", 0.0),
            "r_squared": reg.get("r_squared", 0.0),
            "yorum": reg.get("interpretation", ""),
        },
        "yonetici_ozeti": cross.get("manager_takeaway", ""),
        "bolge_ortalamalari": {
            "x_metrik_ort": cross.get("region_x_avg"),
            "sikayet_ort_pct": cross.get("region_y_avg"),
        },
        "aktif_analitik_kurallar": {
            "anomali_farki_puan": rules.anomaly_delta_pp,
            "kronik_esik_pct": rules.chronic_threshold_pct,
            "tek_kanal_fark_puan": rules.single_channel_gap_pp,
        },
    }
    summary = (
        f"{cross['x_metric_meta']['label']} regresyonu: "
        f"r={reg.get('r', 0):.2f}, R²={reg.get('r_squared', 0):.2f}"
    )
    return result, summary


def _tool_get_simulation_and_calibration_insights(
    db: Session, category: str, branch_id: int | None = None
) -> tuple[dict[str, Any], str]:
    ensure_initial_calibrations(db)
    valid_cat = category if category in CATEGORY_META else "Siparis_Dogrulugu_Eksik"

    cat_calibs = (
        db.query(SimulationCalibration)
        .filter(SimulationCalibration.category == valid_cat)
        .order_by(SimulationCalibration.sample_count.desc())
        .all()
    )
    all_calibs = db.query(SimulationCalibration).all()

    calib_items = []
    for c in cat_calibs:
        success_rate = round((c.success_count / c.sample_count) * 100.0, 1) if c.sample_count else None
        calib_items.append(
            {
                "mudahale_tipi": INTERVENTION_TYPE_LABELS.get(c.intervention_type, c.intervention_type),
                "intervention_type": c.intervention_type,
                "kalibrasyon_carpani": round(c.posterior_mean, 3),
                "belirsizlik_std": round(c.posterior_std, 3),
                "dogrulanmis_ornek": c.sample_count,
                "basarili_aksiyon": c.success_count,
                "basari_orani_pct": success_rate,
                "ort_tahmin_hatasi_puan": round(c.avg_abs_error_pp, 2),
                "guven_skoru_pct": round(c.confidence_score_pct, 1),
            }
        )

    global_samples = sum(c.sample_count for c in all_calibs)
    global_success = sum(c.success_count for c in all_calibs)
    global_success_pct = round((global_success / global_samples) * 100.0, 1) if global_samples else 0.0
    global_avg_conf = (
        round(sum(c.confidence_score_pct for c in all_calibs) / len(all_calibs), 1)
        if all_calibs
        else 55.0
    )
    global_avg_err = (
        round(sum(c.avg_abs_error_pp * c.sample_count for c in all_calibs) / global_samples, 2)
        if global_samples
        else 0.0
    )

    runs_q = (
        db.query(SimulationRun)
        .options(joinedload(SimulationRun.branch))
        .filter(SimulationRun.evaluation_status == "evaluated")
        .order_by(SimulationRun.evaluated_at.desc())
    )
    evaluated_runs = runs_q.all()
    prioritized = [r for r in evaluated_runs if r.category == valid_cat and (branch_id is None or r.branch_id == branch_id)]
    if len(prioritized) < 5:
        seen = {r.id for r in prioritized}
        for r in evaluated_runs:
            if r.id not in seen and (r.category == valid_cat or (branch_id is not None and r.branch_id == branch_id)):
                prioritized.append(r)
                seen.add(r.id)
    if len(prioritized) < 3:
        seen = {r.id for r in prioritized}
        for r in evaluated_runs:
            if r.id not in seen:
                prioritized.append(r)
                seen.add(r.id)

    lessons = [
        {
            "run_id": r.id,
            "sube": r.branch.short_name if r.branch else "",
            "kategori": CATEGORY_META.get(r.category, {}).get("short", r.category),
            "mudahale_tipi": INTERVENTION_TYPE_LABELS.get(r.intervention_type, r.intervention_type),
            "parametreler": {
                "delta_personel": r.delta_staff,
                "delta_hazirlik_dk": r.delta_prep_minutes,
                "kontrol_listesi_pct": r.checklist_adoption_pct,
            },
            "baslangic_pct": r.baseline_rate_pct,
            "tahmin_pct": r.expected_rate_pct,
            "gerceklesen_pct": r.actual_rate_pct,
            "tahmin_hatasi_puan": r.prediction_error_pp,
            "dogruluk_pct": r.accuracy_score_pct,
            "sonuc": VERDICT_LABELS.get(r.outcome_verdict, r.outcome_verdict),
        }
        for r in prioritized[:5]
    ]

    result = {
        "kategori": CATEGORY_META[valid_cat]["label"],
        "kategori_kalibrasyonlari": calib_items,
        "kalibrasyon_notu": (
            "Kategori için doğrulanmış kalibrasyon verisi mevcut."
            if calib_items
            else "Bu kategori henüz ön-dağılımda (çarpan 1.00, güven %55); global başarı ortalaması referans alınabilir."
        ),
        "global_ozet": {
            "toplam_dogrulanmis_aksiyon": global_samples,
            "genel_basari_orani_pct": global_success_pct,
            "ort_guven_skoru_pct": global_avg_conf,
            "ort_tahmin_hatasi_puan": global_avg_err,
        },
        "gecmis_tahmin_gercek_dersleri": lessons,
    }
    if calib_items:
        top = calib_items[0]
        summary = (
            f"Kalibrasyon: {top['dogrulanmis_ornek']} doğrulama, "
            f"başarı %{top['basari_orani_pct']}, çarpan {top['kalibrasyon_carpani']}x "
            f"(güven %{top['guven_skoru_pct']})"
        )
    else:
        summary = f"Kategori ön-dağılımda (1.0x, güven %55) · Global başarı %{global_success_pct} ({global_samples} doğrulama)"
    return result, summary


def execute_tool(
    db: Session, tool_name: str, arguments: dict[str, Any] | None
) -> tuple[dict[str, Any], str]:
    args = arguments or {}
    try:
        if tool_name == "get_branch_full_profile":
            return _tool_get_branch_full_profile(db, int(args["branch_id"]))
        if tool_name == "compare_with_benchmark_branches":
            return _tool_compare_with_benchmark_branches(
                db,
                category=str(args.get("category", "Siparis_Dogrulugu_Eksik")),
                target_branch_id=int(args["target_branch_id"]),
            )
        if tool_name == "search_reviews":
            raw_bid = args.get("branch_id")
            bid = int(raw_bid) if raw_bid is not None else None
            return _tool_search_reviews(
                db,
                branch_id=bid,
                category=args.get("category"),
                keyword=args.get("keyword"),
                platform=args.get("platform"),
                sentiment=str(args.get("sentiment") or "negative"),
                limit=int(args.get("limit") or 10),
            )
        if tool_name == "get_branch_action_history":
            return _tool_get_branch_action_history(db, int(args["branch_id"]))
        if tool_name == "get_region_cross_analysis":
            return _tool_get_region_cross_analysis(
                db,
                category=str(args.get("category", "Siparis_Dogrulugu_Eksik")),
                target_branch_id=int(args["target_branch_id"]),
                x_metric=str(args.get("x_metric", "orders_per_staff")),
            )
        if tool_name == "get_simulation_and_calibration_insights":
            raw_bid = args.get("branch_id")
            bid = int(raw_bid) if raw_bid is not None else None
            return _tool_get_simulation_and_calibration_insights(
                db,
                category=str(args.get("category", "Siparis_Dogrulugu_Eksik")),
                branch_id=bid,
            )
        return {"error": f"Bilinmeyen araç: {tool_name}"}, f"Bilinmeyen araç: {tool_name}"
    except Exception as exc:
        return {"error": str(exc)}, f"Hata: {exc}"
