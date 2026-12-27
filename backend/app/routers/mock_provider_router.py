from __future__ import annotations

import hmac
import random
import secrets
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Branch, BranchOperationalMetric, DataSourceConnector, WorkspaceConfig

router = APIRouter(prefix="/mock-provider/v1", tags=["mock-provider"])

DEFAULT_DEMO_API_KEY = "saha-demo-key-2026"
LIVE_MONTH_KEY = "2026-12"
PLATFORMS = ["yemeksepeti", "trendyol", "migros"]

DEMO_SCENARIOS: dict[str, dict[str, str]] = {
    "normal": {
        "label": "Normal İşleyiş",
        "description": "Ankara Çankaya şubelerinde mevcut profile benzer dengeli yorum ve POS akışı.",
        "tone": "neutral",
    },
    "positive_recovery": {
        "label": "Olumlu Gelişme",
        "description": "Hedef şubede ana şikâyet payı doğal biçimde düşer, hazırlık süresi ~2,5–3,5 dk kısalır.",
        "tone": "positive",
    },
    "partial_improvement": {
        "label": "Kısmi İyileşme",
        "description": "Hedef şubede kademeli toparlanma görülür, hazırlık süresi ~1,2 dk iyileşir.",
        "tone": "info",
    },
    "platform_crisis": {
        "label": "Ani Platform Krizi",
        "description": "Yalnızca Trendyol Yemek kanalında ani teslimat ve paketleme şikâyeti artışı oluşur.",
        "tone": "danger",
    },
}

# 36 distinct realistic Turkish QSR review templates (24 negative across 6 categories + 12 positive)
NEGATIVE_TEMPLATES: list[tuple[str, float, str]] = [
    # Siparis_Dogrulugu_Eksik
    ("Siparis_Dogrulugu_Eksik", 1.0, "Whopper menü söyledim ama Patates Kızartması ve Kola poşetten çıkmadı, eksik ürün göndermişsiniz."),
    ("Siparis_Dogrulugu_Eksik", 2.0, "Ekstra ücretini ödediğim Sarımsaklı Mayonez ve Barbekü Sos yine unutulmuş, sipariş notu hiç okunmuyor."),
    ("Siparis_Dogrulugu_Eksik", 1.0, "Chicken Royale yerine başka bir sandviç koymuşlar, ayrıca 6'lı Nugget kutusu tamamen eksik geldi."),
    ("Siparis_Dogrulugu_Eksik", 2.0, "Soğansız ve turşusuz diye özellikle işaretledim ama Big King içinde ikisi de vardı, fişe bakılmamış."),
    ("Siparis_Dogrulugu_Eksik", 1.0, "İkili King Chicken menüde sadece bir adet içecek çıktı, pipet ve peçete bile konulmamış."),
    # Sicaklik_Tazelik_Paketleme
    ("Sicaklik_Tazelik_Paketleme", 1.0, "Whopper buz gibi gelmiş, Patates Kızartması tamamen yumuşayıp hamurlaşmıştı, hiç yenmedi."),
    ("Sicaklik_Tazelik_Paketleme", 2.0, "Kola kapağı düzgün kapatılmadığı için poşetin içine dökülmüş, Soğan Halkası kutusu ıslanıp dağılmıştı."),
    ("Sicaklik_Tazelik_Paketleme", 1.0, "Steakhouse Burger ekmeği bayat ve kupkuruydu, et de uzun süre beklemiş gibi ılıktı."),
    ("Sicaklik_Tazelik_Paketleme", 2.0, "Milkshake tamamen eriyip su gibi olmuş, sıcak Patates Kızartması ile aynı poşete koymuşlar."),
    ("Sicaklik_Tazelik_Paketleme", 2.0, "Nugget ve Soğan Halkası o kadar bayattı ki ısırılmıyor, yağ çekmiş ve soğuk geldi."),
    # Teslimat_Hizi_Kurye
    ("Teslimat_Hizi_Kurye", 1.0, "Sipariş 72 dakikada teslim edildi, restoran yakın olmasına rağmen kurye bir türlü yola çıkmadı."),
    ("Teslimat_Hizi_Kurye", 2.0, "Tahmini süre 25 dakika görünüyordu ama 58 dakikada kapıya geldi, kurye adresi bulmakta zorlandı."),
    ("Teslimat_Hizi_Kurye", 1.0, "Neredeyse 1 saat 15 dakika bekledik, teslimat gecikince tüm Whopper menü soğumuştu."),
    ("Teslimat_Hizi_Kurye", 2.0, "Kurye paketi kapıda çok acele ve özensiz teslim etti, üstelik 50 dakika gecikmeli geldi."),
    # Urun_Lezzet_Hijyen
    ("Urun_Lezzet_Hijyen", 1.0, "Whopper köftesinin kenarları tamamen yanmış, acı bir yanık tadı geliyordu, çöpe attık."),
    ("Urun_Lezzet_Hijyen", 1.0, "Chicken Royale tavuğu içten çiğ kalmış gibiydi ve ağır bir yanık yağ kokusu vardı."),
    ("Urun_Lezzet_Hijyen", 2.0, "Patates Kızartması aşırı tuzlu ve yanık yağda kızartılmış gibi koyu renkti, hiç lezzetli değildi."),
    ("Urun_Lezzet_Hijyen", 1.0, "Big King içindeki marullar kararmış ve solmuştu, hijyen ve tazelik kontrolü yapılmamış."),
    # Fiyat_Porsiyon_Deger
    ("Fiyat_Porsiyon_Deger", 2.0, "Büyük boy Patates Kızartması seçtim ama kutunun yarısı boş geldi, bu fiyata porsiyon çok küçük."),
    ("Fiyat_Porsiyon_Deger", 2.0, "Steakhouse Burger bu kadar pahalı olmasına rağmen köftesi küçülmüş, fiyat performans hiç tatmin etmedi."),
    ("Fiyat_Porsiyon_Deger", 2.0, "Ranch Sos ve Sarımsaklı Mayonez ekstra ücretli ama minicik gramajda, menü fiyatına değmiyor."),
    # Platform_Destek_Iade
    ("Platform_Destek_Iade", 1.0, "Eksik gelen Nugget için uygulama canlı desteğe yazdım ama otomatik yanıt verip talebi kapattılar, iade yapılmadı."),
    ("Platform_Destek_Iade", 1.0, "Sipariş 45 dakika bekletildikten sonra platform üzerinden habersiz iptal edildi, ücret iadesi hâlâ yatmadı."),
    ("Platform_Destek_Iade", 2.0, "Yanlış ürün gönderildiği için destek hattından değişim istedim, restoranla iletişim kurulamadığını söyleyip çözümsüz bıraktılar."),
]

POSITIVE_TEMPLATES: list[tuple[float, str]] = [
    (4.0, "Whopper menü vaktinde ve sıcak geldi, bir sorun yaşamadım."),
    (5.0, "Hızlı teslimat, eksiksiz geldi. Teşekkürler."),
    (4.0, "Her zamanki standartta, Chicken Royale ve Kola sorunsuz ulaştı."),
    (4.0, "Big King sıcaktı, sipariş tam geldi."),
    (4.0, "Soğan Halkası ve Nugget tazeydi, soslar da unutulmamış."),
    (5.0, "Steakhouse Burger iyi pişmişti, hızlı ulaştı."),
    (4.0, "İkili Whopper menü vaktinde ve doğru geldi."),
    (4.0, "Milkshake erimeden geldi, paketleme düzgündü."),
    (5.0, "King Chicken menü sıcak geldi, teşekkürler."),
    (4.0, "Patates Kızartması tazeydi, normal sürede teslim edildi."),
    (4.0, "Akşam yoğunluğuna rağmen makul sürede eksiksiz ulaştı."),
    (5.0, "Sorunsuz bir siparişti, sıcak ve tam geldi."),
]

CRISIS_CATEGORIES = {"Teslimat_Hizi_Kurye", "Sicaklik_Tazelik_Paketleme", "Platform_Destek_Iade"}
MINOR_BACKGROUND_CATEGORIES = {"Fiyat_Porsiyon_Deger", "Urun_Lezzet_Hijyen", "Platform_Destek_Iade"}


def _verify_api_key(
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
    db: Session = Depends(get_db),
) -> str:
    candidate = (x_api_key or "").strip()
    if not candidate:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-API-Key başlığı gerekli.",
        )

    valid_keys = {DEFAULT_DEMO_API_KEY}
    active_connectors = (
        db.query(DataSourceConnector)
        .filter(DataSourceConnector.api_key != "")
        .all()
    )
    for conn in active_connectors:
        if conn.api_key:
            valid_keys.add(conn.api_key.strip())

    if not any(hmac.compare_digest(candidate, key) for key in valid_keys):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz X-API-Key.",
        )
    return candidate


def _resolve_workspace_and_target(db: Session) -> tuple[str, Branch | None, list[Branch]]:
    branches = (
        db.query(Branch)
        .filter(Branch.is_active.is_(True))
        .order_by(Branch.id.asc())
        .all()
    )
    ws = db.query(WorkspaceConfig).filter(WorkspaceConfig.id == 1).first()
    scenario = ws.demo_scenario if (ws and ws.demo_scenario in DEMO_SCENARIOS) else "normal"

    target: Branch | None = None
    if ws and ws.demo_target_branch_id:
        target = next((b for b in branches if b.id == ws.demo_target_branch_id), None)
    if target is None:
        target = next((b for b in branches if b.code == "BK-CEBECI"), branches[0] if branches else None)
    return scenario, target, branches


def _pick_review_text(
    is_negative: bool,
    crisis_only: bool,
    used_texts: set[str],
    minor_background_only: bool = False,
) -> tuple[float, str]:
    if is_negative:
        if crisis_only:
            pool = [t for t in NEGATIVE_TEMPLATES if t[0] in CRISIS_CATEGORIES]
        elif minor_background_only:
            pool = [t for t in NEGATIVE_TEMPLATES if t[0] in MINOR_BACKGROUND_CATEGORIES]
        else:
            pool = NEGATIVE_TEMPLATES
        fresh = [t for t in pool if t[2] not in used_texts]
        _, rating, text = random.choice(fresh or pool)
        return rating, text

    fresh_pos = [t for t in POSITIVE_TEMPLATES if t[1] not in used_texts]
    rating, text = random.choice(fresh_pos or POSITIVE_TEMPLATES)
    return rating, text


@router.get("/health")
def provider_health(_api_key: str = Depends(_verify_api_key)):
    return {
        "status": "ok",
        "provider": "Saha Mock 3P & POS Gateway",
        "version": "1.0",
    }


@router.get("/reviews")
def get_mock_reviews(
    limit: int = Query(3, ge=1, le=20),
    platform: str | None = Query(None),
    _api_key: str = Depends(_verify_api_key),
    db: Session = Depends(get_db),
):
    scenario, target_branch, branches = _resolve_workspace_and_target(db)
    if not branches:
        return {"provider": "qsr_3p_gateway", "scenario": scenario, "items": []}

    forced_platform = platform.strip().lower() if platform and platform.strip().lower() in PLATFORMS else None
    other_branches = [b for b in branches if not target_branch or b.id != target_branch.id]
    now_stamp = datetime.now(timezone.utc).strftime("%H%M%S")
    used_texts: set[str] = set()
    items: list[dict[str, Any]] = []

    for idx in range(limit):
        # Choose branch based on scenario focus
        if scenario in ("positive_recovery", "partial_improvement") and target_branch:
            branch = target_branch if (random.random() < 0.68 or not other_branches) else random.choice(other_branches)
        else:
            branch = random.choice(branches)

        # Choose platform: honor explicit platform filter when provided by per-platform connector
        if forced_platform:
            chosen_platform = forced_platform
        elif scenario == "platform_crisis":
            chosen_platform = "trendyol" if random.random() < 0.68 else random.choice(["yemeksepeti", "migros"])
        else:
            chosen_platform = random.choice(PLATFORMS)

        # Realistic QSR review distribution accounting for reporting bias
        is_target = target_branch is not None and branch.id == target_branch.id
        crisis_mode = False
        minor_bg_only = False
        if scenario == "positive_recovery" and is_target:
            roll = random.random()
            if roll < 0.42:
                is_negative = False
            elif roll < 0.80:
                is_negative = True
                minor_bg_only = True
            else:
                is_negative = True
        elif scenario == "partial_improvement" and is_target:
            roll = random.random()
            if roll < 0.30:
                is_negative = False
            elif roll < 0.62:
                is_negative = True
                minor_bg_only = True
            else:
                is_negative = True
        elif scenario == "platform_crisis" and chosen_platform == "trendyol":
            is_negative = random.random() < 0.88
            crisis_mode = True
        else:
            is_negative = random.random() < 0.60

        rating, text = _pick_review_text(is_negative, crisis_mode, used_texts, minor_bg_only)
        used_texts.add(text)

        day = random.randint(10, 26)
        ext_id = f"LIVE-202612-{now_stamp}-{secrets.token_hex(2).upper()}{idx}"
        items.append(
            {
                "external_id": ext_id,
                "branch_code": branch.code,
                "platform": chosen_platform,
                "review_date": f"{LIVE_MONTH_KEY}-{day:02d}",
                "month_key": LIVE_MONTH_KEY,
                "rating": rating,
                "text": text,
            }
        )

    return {
        "provider": "qsr_3p_gateway",
        "scenario": scenario,
        "items": items,
    }


@router.get("/pos-metrics")
def get_mock_pos_metrics(
    _api_key: str = Depends(_verify_api_key),
    db: Session = Depends(get_db),
):
    scenario, target_branch, branches = _resolve_workspace_and_target(db)
    if not branches:
        return {
            "provider": "qsr_pos_kds_gateway",
            "scenario": scenario,
            "month_key": LIVE_MONTH_KEY,
            "items": [],
        }

    # Fetch baseline 2026-11 metrics (fallback to latest non-live metric per branch)
    all_metrics = (
        db.query(BranchOperationalMetric)
        .filter(BranchOperationalMetric.is_live_stream.is_(False))
        .order_by(BranchOperationalMetric.month_key.desc())
        .all()
    )
    baseline_by_branch: dict[int, BranchOperationalMetric] = {}
    for m in all_metrics:
        if m.branch_id not in baseline_by_branch or m.month_key == "2026-11":
            if m.branch_id in baseline_by_branch and baseline_by_branch[m.branch_id].month_key == "2026-11":
                continue
            baseline_by_branch[m.branch_id] = m

    items: list[dict[str, Any]] = []
    for branch in branches:
        base = baseline_by_branch.get(branch.id)
        staff = base.staff_count if base else 14
        orders = base.daily_orders if base else 340
        prep = float(base.avg_prep_minutes) if base else 13.5
        couriers = base.courier_count if base else 6

        is_target = target_branch is not None and branch.id == target_branch.id

        if scenario == "positive_recovery" and is_target:
            staff = staff + random.choice([1, 2])
            prep = max(6.5, round(prep - random.uniform(2.5, 3.5), 1))
            orders = max(40, orders + random.randint(10, 28))
            couriers = couriers + 1
        elif scenario == "partial_improvement" and is_target:
            staff = staff + random.choice([0, 1])
            prep = max(7.0, round(prep - random.uniform(1.0, 1.5), 1))
            orders = max(40, orders + random.randint(4, 16))
        elif scenario == "platform_crisis":
            prep = round(prep + random.uniform(0.3, 0.9), 1)
            orders = max(40, orders + random.randint(-15, 10))
        else:
            prep = max(6.5, round(prep + random.uniform(-0.4, 0.4), 1))
            orders = max(40, orders + random.randint(-12, 12))

        items.append(
            {
                "branch_code": branch.code,
                "staff_count": int(staff),
                "daily_orders": int(orders),
                "avg_prep_minutes": float(prep),
                "courier_count": int(couriers),
            }
        )

    return {
        "provider": "qsr_pos_kds_gateway",
        "scenario": scenario,
        "month_key": LIVE_MONTH_KEY,
        "items": items,
    }
