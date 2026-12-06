#!/usr/bin/env python3
"""
Seeds the relational SQLite (or PostgreSQL) database with:
- Default mode (15 branches):
    * 3 real pilot Ankara Cankaya branches with ALL 811 real reviews & 1,473 ABSA aspects (data_origin='real')
    * 12 additional verified Ankara Cankaya Burger King locations with ~3,050 realistic expansion reviews (data_origin='synthetic')
    * Monthly operational telemetry calibrated to TAB Gida 2025 Annual Report averages
    * RBAC users (1 Group Manager, 15 Branch Managers, 1 Analyst)
    * Realistic starter action cases demonstrating the Amazon-style step-by-step approval & feedback flow
- Pilot-only mode (--pilot-only):
    * Seeds strictly the 3 real pilot branches and 811 real reviews.
"""

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.auth import hash_password
from app.database import Base, SessionLocal, engine
from app.models import (
    ActionCase,
    ActionStepLog,
    AnalyticsRule,
    Branch,
    BranchOperationalMetric,
    Region,
    Review,
    ReviewAspect,
    User,
)
from regional_expansion import EXPANSION_BRANCHES, generate_expansion_dataset

ABSA_PATH = PROJECT_ROOT / "data" / "02_processed" / "reviews_absa.json"

PILOT_BRANCH_SEEDS = [
    {
        "code": "BK-CEBECI",
        "name": "Burger King - Cebeci",
        "short_name": "Cebeci",
        "district": "Çankaya",
        "address": "Cemal Gürsel Cd., Cebeci, Çankaya / Ankara",
        "branch_type": "Cadde · Paket Ağırlıklı",
        "lat": 39.9303,
        "lng": 32.8742,
        "manager_email": "cebeci@qsr.local",
        "manager_name": "Merve Kaya",
    },
    {
        "code": "BK-REMZI",
        "name": "Burger King - Remzi Oguz Arik",
        "short_name": "Remzi Oğuz Arık",
        "district": "Çankaya",
        "address": "Tunalı Hilmi / Bestekar, Remzi Oğuz Arık, Çankaya / Ankara",
        "branch_type": "Merkezi Cadde",
        "lat": 39.9073,
        "lng": 32.8608,
        "manager_email": "remzi@qsr.local",
        "manager_name": "Burak Demir",
    },
    {
        "code": "BK-SARACOGLU",
        "name": "Burger King - Saracoglu",
        "short_name": "Saraçoğlu",
        "district": "Çankaya",
        "address": "Namık Kemal / Saraçoğlu Mah., Çankaya / Ankara",
        "branch_type": "İş & Yaya Merkezi",
        "lat": 39.9177,
        "lng": 32.8528,
        "manager_email": "saracoglu@qsr.local",
        "manager_name": "Selin Arslan",
    },
]

PILOT_TELEMETRY = {
    "BK-CEBECI": {
        "2026-04": (14, 378, 14.4, 6),
        "2026-05": (14, 392, 14.9, 6),
        "2026-06": (13, 385, 15.2, 6),
        "2026-07": (13, 370, 14.8, 6),
        "2026-08": (13, 405, 15.6, 6),
        "2026-09": (13, 438, 16.9, 7),
        "2026-10": (14, 425, 16.1, 7),
        "2026-11": (13, 446, 17.2, 7),
    },
    "BK-REMZI": {
        "2026-04": (16, 326, 12.6, 6),
        "2026-05": (16, 338, 13.0, 6),
        "2026-06": (15, 332, 13.2, 5),
        "2026-07": (15, 318, 12.9, 5),
        "2026-08": (15, 344, 13.8, 5),
        "2026-09": (15, 362, 14.5, 6),
        "2026-10": (16, 355, 13.9, 6),
        "2026-11": (15, 368, 14.7, 6),
    },
    "BK-SARACOGLU": {
        "2026-04": (15, 272, 11.8, 4),
        "2026-05": (15, 286, 12.1, 4),
        "2026-06": (14, 280, 12.4, 4),
        "2026-07": (14, 264, 11.9, 4),
        "2026-08": (14, 294, 12.9, 4),
        "2026-09": (14, 308, 13.4, 4),
        "2026-10": (15, 302, 13.0, 4),
        "2026-11": (14, 314, 13.7, 4),
    },
}


def run_seed(reset: bool = False, pilot_only: bool = False):
    if reset:
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        if db.query(Branch).count() > 0 and not reset:
            print("Veritabanı zaten dolu. Sıfırlamak için --reset kullanın.")
            return

        # 1. Region
        region = Region(name="Ankara Çankaya Bölgesi", city="Ankara")
        db.add(region)
        db.flush()

        # 2. Branches & Branch Managers
        pw_hash = hash_password("123456")
        gm_user = User(
            email="mudur@qsr.local",
            password_hash=pw_hash,
            full_name="Ahmet Yılmaz",
            title="Grup Müdürü · Ankara Çankaya",
            role="group_manager",
            region_id=region.id,
        )
        analyst_user = User(
            email="analist@qsr.local",
            password_hash=pw_hash,
            full_name="Emre Şahin",
            title="Operasyon Veri Analisti",
            role="analyst",
            region_id=region.id,
        )
        db.add_all([gm_user, analyst_user])
        db.flush()

        branch_specs = list(PILOT_BRANCH_SEEDS)
        if not pilot_only:
            branch_specs.extend(EXPANSION_BRANCHES)

        branch_by_name: dict[str, Branch] = {}
        branch_by_code: dict[str, Branch] = {}
        manager_by_code: dict[str, User] = {}

        for spec in branch_specs:
            b = Branch(
                region_id=region.id,
                code=spec["code"],
                name=spec["name"],
                short_name=spec["short_name"],
                district=spec["district"],
                address=spec["address"],
                branch_type=spec["branch_type"],
                lat=spec["lat"],
                lng=spec["lng"],
            )
            db.add(b)
            db.flush()
            branch_by_name[b.name] = b
            branch_by_code[b.code] = b

            bm = User(
                email=spec["manager_email"],
                password_hash=pw_hash,
                full_name=spec["manager_name"],
                title=f"Restoran Müdürü · {b.short_name}",
                role="branch_manager",
                region_id=region.id,
                branch_id=b.id,
            )
            db.add(bm)
            db.flush()
            manager_by_code[b.code] = bm

        # 3. Default Analytics Rules
        rules = AnalyticsRule(
            anomaly_delta_pp=4.0,
            chronic_threshold_pct=25.0,
            consistency_min_months=2,
            single_channel_gap_pp=15.0,
            min_reviews_for_trend=5,
            updated_by_id=analyst_user.id,
        )
        db.add(rules)

        # 4. Real 811 Pilot Reviews & 1,473 Validated ABSA Aspects
        raw = json.loads(ABSA_PATH.read_text(encoding="utf-8"))
        real_review_count = 0
        aspect_count = 0
        for row in raw["reviews"]:
            branch = branch_by_name.get(row["branch_name"])
            if not branch:
                continue
            r_date = row["date"]
            rev = Review(
                review_code=row["review_id"],
                branch_id=branch.id,
                platform=row["platform"],
                review_date=r_date,
                month_key=r_date[:7],
                rating=float(row["rating"]),
                text=row["text"],
                severity_flag=row.get("severity_flag", "low"),
                mentioned_products_json=json.dumps(row.get("mentioned_products", []), ensure_ascii=False),
                data_origin="real",
            )
            db.add(rev)
            db.flush()
            real_review_count += 1

            for asp in row.get("aspects", []):
                db.add(
                    ReviewAspect(
                        review_id=rev.id,
                        category=asp["category"],
                        sentiment=asp["sentiment"],
                        sub_issue=asp.get("sub_issue", ""),
                        rationale_quote=asp.get("rationale_quote", ""),
                        verified_by_analyst=False,
                    )
                )
                aspect_count += 1

        # 5. Pilot Operational Telemetry
        all_telemetry = dict(PILOT_TELEMETRY)
        syn_review_count = 0

        if not pilot_only:
            syn_reviews, exp_telemetry = generate_expansion_dataset(start_code_num=812)
            all_telemetry.update(exp_telemetry)

            for row in syn_reviews:
                branch = branch_by_code.get(row["branch_code"])
                if not branch:
                    continue
                rev = Review(
                    review_code=row["review_code"],
                    branch_id=branch.id,
                    platform=row["platform"],
                    review_date=row["review_date"],
                    month_key=row["month_key"],
                    rating=float(row["rating"]),
                    text=row["text"],
                    severity_flag=row["severity_flag"],
                    mentioned_products_json=json.dumps(row["mentioned_products"], ensure_ascii=False),
                    data_origin="synthetic",
                )
                db.add(rev)
                db.flush()
                syn_review_count += 1

                for asp in row["aspects"]:
                    db.add(
                        ReviewAspect(
                            review_id=rev.id,
                            category=asp["category"],
                            sentiment=asp["sentiment"],
                            sub_issue=asp["sub_issue"],
                            rationale_quote=asp["rationale_quote"],
                            verified_by_analyst=False,
                        )
                    )
                    aspect_count += 1

        tel_count = 0
        for code, months in all_telemetry.items():
            b = branch_by_code.get(code)
            if not b:
                continue
            for ym, (staff, orders, prep, couriers) in months.items():
                db.add(
                    BranchOperationalMetric(
                        branch_id=b.id,
                        month_key=ym,
                        staff_count=staff,
                        daily_orders=orders,
                        avg_prep_minutes=prep,
                        courier_count=couriers,
                        data_source="calibrated_synthetic",
                    )
                )
                tel_count += 1

        # 6. Starter Action Cases
        now = datetime.now(timezone.utc)

        case1 = ActionCase(
            case_code="AKS-2026-001",
            branch_id=branch_by_code["BK-CEBECI"].id,
            category="Siparis_Dogrulugu_Eksik",
            title="Cebeci Paketleme Kontrol Fişi ve Stok Kapama Protokolü",
            root_cause_type="ic_sistemik",
            root_cause_summary=(
                "Cebeci şubesinde eksik ürün ve yanlış ürün ikamesi tüm kanallarda (Trendyol %70, YS %52, Migros %40) "
                "ardışık 4 aydır sürüyor. Çalışan başına günlük sipariş yükü bölge ortalamasının belirgin üzerinde."
            ),
            action_plan=(
                "1) Akşam yoğun saatlerde (18:00–22:00) paket kapatma öncesi çift kontrol (hazırlayan + toplayıcı parafı) uygulanması.\n"
                "2) Stokta biten içecek/dondurma ürünlerinin 3P platform menülerinde anlık pasife alınması ve izinsiz ikame yapılmaması.\n"
                "3) Yoğun vardiya saatine +1 geçici toplayıcı personel desteği planlanması."
            ),
            baseline_rate_pct=57.7,
            target_rate_pct=35.0,
            current_step=3,
            status="waiting_manager_approval",
            created_by_id=gm_user.id,
            created_at=now - timedelta(days=5),
            updated_at=now - timedelta(hours=4),
        )
        db.add(case1)
        db.flush()
        db.add_all([
            ActionStepLog(
                case_id=case1.id,
                step_number=1,
                actor_user_id=gm_user.id,
                action_type="created",
                note="Cebeci şubesi eksik ürün anomalisi ve yüksek çalışan iş yükü bulgusuyla süreç başlatıldı.",
                created_at=now - timedelta(days=5),
            ),
            ActionStepLog(
                case_id=case1.id,
                step_number=1,
                actor_user_id=gm_user.id,
                action_type="approved",
                note="Kök nedenin şube içi paketleme ve stok senkronizasyonu kaynaklı olduğu onaylandı.",
                created_at=now - timedelta(days=4, hours=20),
            ),
            ActionStepLog(
                case_id=case1.id,
                step_number=2,
                actor_user_id=gm_user.id,
                action_type="approved",
                note="3 maddelik saha planı onaylandı ve Cebeci Restoran Müdürüne iletildi.",
                created_at=now - timedelta(days=4),
            ),
            ActionStepLog(
                case_id=case1.id,
                step_number=3,
                actor_user_id=manager_by_code["BK-CEBECI"].id,
                action_type="branch_feedback",
                note=(
                    "Akşam vardiyasında dış poşet kontrol listesi uygulamasına geçildi ve vardiya liderine "
                    "Trendyol/YS anlık stok kapama yetkisi tanımlandı. İlk 3 günde içecek ikame hatası yarıya düştü; "
                    "hafta sonu ek toplayıcı vardiyası için onayınızı bekliyoruz."
                ),
                created_at=now - timedelta(hours=4),
            ),
        ])

        case2 = ActionCase(
            case_code="AKS-2026-002",
            branch_id=branch_by_code["BK-SARACOGLU"].id,
            category="Teslimat_Hizi_Kurye",
            title="Saraçoğlu Yoğun Saat Kurye Çıkış ve Hazırlık Senkronizasyonu",
            root_cause_type="ic_sistemik",
            root_cause_summary=(
                "Saraçoğlu şubesinde teslimat hızı şikâyetleri bölge ortalamasının üzerinde. "
                "Şubenin aktif kurye kapasitesi (4) diğer şubelere göre düşük seyrediyor."
            ),
            action_plan=(
                "1) Öğle (12:00–14:30) ve akşam (18:30–21:00) pik saatlerinde paket sipariş hazırlık önceliğinin ayrılması.\n"
                "2) Kurye teslim alma bekleme sürelerinin 5 gün boyunca vardiya liderince kayıt altına alınması.\n"
                "3) Platform kuryesi gecikme saatlerinin raporlanarak bölge müdürlüğüne iletilmesi."
            ),
            baseline_rate_pct=20.5,
            target_rate_pct=13.0,
            current_step=3,
            status="waiting_branch_feedback",
            created_by_id=gm_user.id,
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(days=1),
        )
        db.add(case2)
        db.flush()
        db.add_all([
            ActionStepLog(
                case_id=case2.id,
                step_number=1,
                actor_user_id=gm_user.id,
                action_type="created",
                note="Saraçoğlu teslimat hızı anomalisi incelenmek üzere açıldı.",
                created_at=now - timedelta(days=2),
            ),
            ActionStepLog(
                case_id=case2.id,
                step_number=1,
                actor_user_id=gm_user.id,
                action_type="approved",
                note="Kök neden incelemesi onaylandı.",
                created_at=now - timedelta(days=1, hours=18),
            ),
            ActionStepLog(
                case_id=case2.id,
                step_number=2,
                actor_user_id=gm_user.id,
                action_type="approved",
                note="Saha uygulama planı onaylandı ve Saraçoğlu Restoran Müdürüne atandı.",
                created_at=now - timedelta(days=1),
            ),
        ])

        if not pilot_only and "BK-BALGAT" in branch_by_code:
            case3 = ActionCase(
                case_code="AKS-2026-003",
                branch_id=branch_by_code["BK-BALGAT"].id,
                category="Teslimat_Hizi_Kurye",
                title="Balgat Trendyol Yemek Kurye SLA Eskalasyonu",
                root_cause_type="tekil_3p_kanal",
                root_cause_summary=(
                    "Balgat şubesinde teslimat gecikmeleri yalnızca Trendyol Yemek kanalında yoğunlaşıyor; "
                    "Yemeksepeti ve Migros kanallarında teslimat süreleri normal bantta."
                ),
                action_plan=(
                    "1) Trendyol Yemek bölge operasyon temsilcisine son 30 gün kurye gecikme raporu iletilmesi.\n"
                    "2) Pik öğle saatlerinde teslimat yarıçapı ve tahmini süre ayarının güncellenmesi."
                ),
                baseline_rate_pct=24.0,
                target_rate_pct=12.0,
                current_step=2,
                status="waiting_manager_approval",
                created_by_id=gm_user.id,
                created_at=now - timedelta(days=1),
                updated_at=now - timedelta(hours=6),
            )
            db.add(case3)
            db.flush()
            db.add_all([
                ActionStepLog(
                    case_id=case3.id,
                    step_number=1,
                    actor_user_id=gm_user.id,
                    action_type="created",
                    note="Balgat tekil platform (Trendyol) kurye gecikmesi için süreç açıldı.",
                    created_at=now - timedelta(days=1),
                ),
                ActionStepLog(
                    case_id=case3.id,
                    step_number=1,
                    actor_user_id=gm_user.id,
                    action_type="approved",
                    note="Sorunun şube içi değil Trendyol 3P kurye kaynaklı olduğu doğrulandı.",
                    created_at=now - timedelta(hours=6),
                ),
            ])

        db.commit()
        mode_str = "PILOT (3 gerçek şube)" if pilot_only else f"TAM BÖLGE ({len(branch_by_code)} şube)"
        print(
            f"Seed tamamlandı [{mode_str}]: {len(branch_by_code)} şube, "
            f"{real_review_count} gerçek + {syn_review_count} genişletme = {real_review_count + syn_review_count} yorum, "
            f"{aspect_count} ABSA etiketi, {tel_count} aylık telemetri kaydı."
        )
    finally:
        db.close()


if __name__ == "__main__":
    run_seed(
        reset="--reset" in sys.argv,
        pilot_only="--pilot-only" in sys.argv,
    )
