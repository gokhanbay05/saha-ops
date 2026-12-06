"""
Generates hyper-realistic Turkish QSR delivery reviews for 12 verified Ankara Burger King branches,
modeled closely on the real statistical profile, brevity (median ~67 chars), casual phrasing,
exact Burger King menu items, and platform rating granularity of our 811 real scraped reviews.

- Yemeksepeti uses integer ratings (1.0..5.0)
- Trendyol Yemek & Migros Yemek use 1/3-step ratings (1.0, 1.3, 1.7, ..., 5.0)
- Every generated aspect's rationale_quote is guaranteed to be an exact verbatim substring of review text.
"""

import random
from datetime import date, timedelta
from typing import Any

EXPANSION_BRANCHES = [
    {
        "code": "BK-KIZILAY",
        "name": "Burger King - Kızılay Karanfil",
        "short_name": "Kızılay Karanfil",
        "district": "Çankaya",
        "address": "Karanfil 2. Sk. No:30/16, Kızılay, Çankaya / Ankara",
        "branch_type": "Cadde · Paket Ağırlıklı",
        "lat": 39.9195,
        "lng": 32.8559,
        "manager_email": "kizilay@qsr.local",
        "manager_name": "Emre Karahan",
        "review_target": 320,
        "base_staff": 13,
        "base_orders": 438,
        "base_prep": 16.4,
        "base_couriers": 6,
        # High load downtown branch -> Anomaly in Siparis/Eksik & high Sicaklik
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.46,
            "Sicaklik_Tazelik_Paketleme": 0.34,
            "Teslimat_Hizi_Kurye": 0.17,
            "Urun_Lezzet_Hijyen": 0.11,
            "Fiyat_Porsiyon_Deger": 0.10,
            "Platform_Destek_Iade": 0.09,
        },
        "platform_boost": {},
        "trend_drift": 0.08,
    },
    {
        "code": "BK-BAHCELIEVLER",
        "name": "Burger King - Bahçelievler 7. Cadde",
        "short_name": "Bahçelievler 7. Cd.",
        "district": "Çankaya",
        "address": "Bahçelievler Mah., 7. Cd. 69. Sk. No:27, Çankaya / Ankara",
        "branch_type": "Üniversite / Kampüs Çevresi",
        "lat": 39.9193,
        "lng": 32.8224,
        "manager_email": "bahceli@qsr.local",
        "manager_name": "Zeynep Aydın",
        "review_target": 305,
        "base_staff": 13,
        "base_orders": 420,
        "base_prep": 15.8,
        "base_couriers": 5,
        # Busy student area -> Anomaly in Siparis/Eksik & Hiz/Kurye
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.43,
            "Sicaklik_Tazelik_Paketleme": 0.29,
            "Teslimat_Hizi_Kurye": 0.26,
            "Urun_Lezzet_Hijyen": 0.10,
            "Fiyat_Porsiyon_Deger": 0.13,
            "Platform_Destek_Iade": 0.08,
        },
        "platform_boost": {},
        "trend_drift": 0.06,
    },
    {
        "code": "BK-TUNALI",
        "name": "Burger King - Tunalı Hilmi",
        "short_name": "Tunalı Hilmi",
        "district": "Çankaya",
        "address": "Kavaklıdere Mah., Tunalı Hilmi Cd. No:110, Çankaya / Ankara",
        "branch_type": "Merkezi Cadde",
        "lat": 39.9039,
        "lng": 32.8602,
        "manager_email": "tunali@qsr.local",
        "manager_name": "Caner Öztürk",
        "review_target": 265,
        "base_staff": 15,
        "base_orders": 360,
        "base_prep": 14.9,
        "base_couriers": 6,
        # Anomaly in Sicaklik/Paket
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.28,
            "Sicaklik_Tazelik_Paketleme": 0.41,
            "Teslimat_Hizi_Kurye": 0.15,
            "Urun_Lezzet_Hijyen": 0.12,
            "Fiyat_Porsiyon_Deger": 0.09,
            "Platform_Destek_Iade": 0.07,
        },
        "platform_boost": {},
        "trend_drift": 0.03,
    },
    {
        "code": "BK-BALGAT",
        "name": "Burger King - Balgat",
        "short_name": "Balgat",
        "district": "Çankaya",
        "address": "Oğuzlar Mah., 1379. Sk. No:15/13-14, Balgat, Çankaya / Ankara",
        "branch_type": "İş & Yaya Merkezi",
        "lat": 39.9061,
        "lng": 32.8172,
        "manager_email": "balgat@qsr.local",
        "manager_name": "Hakan Yıldız",
        "review_target": 250,
        "base_staff": 15,
        "base_orders": 342,
        "base_prep": 13.6,
        "base_couriers": 4,
        # Genuine Single-3P Channel Anomaly (Trendyol delivery delays!)
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.24,
            "Sicaklik_Tazelik_Paketleme": 0.23,
            "Teslimat_Hizi_Kurye": 0.09,
            "Urun_Lezzet_Hijyen": 0.08,
            "Fiyat_Porsiyon_Deger": 0.08,
            "Platform_Destek_Iade": 0.07,
        },
        "platform_boost": {
            ("trendyol", "Teslimat_Hizi_Kurye"): 0.44,
            ("trendyol", "Sicaklik_Tazelik_Paketleme"): 0.18,
        },
        "trend_drift": 0.04,
    },
    {
        "code": "BK-DIKMEN",
        "name": "Burger King - Dikmen",
        "short_name": "Dikmen",
        "district": "Çankaya",
        "address": "Dikmen Cd. No:338/14, Dikmen, Çankaya / Ankara",
        "branch_type": "Cadde · Paket Ağırlıklı",
        "lat": 39.8825,
        "lng": 32.8414,
        "manager_email": "dikmen@qsr.local",
        "manager_name": "Derya Çelik",
        "review_target": 235,
        "base_staff": 14,
        "base_orders": 328,
        "base_prep": 14.1,
        "base_couriers": 4,
        # Single-3P Channel spike on Yemeksepeti delivery/temp
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.25,
            "Sicaklik_Tazelik_Paketleme": 0.24,
            "Teslimat_Hizi_Kurye": 0.09,
            "Urun_Lezzet_Hijyen": 0.09,
            "Fiyat_Porsiyon_Deger": 0.09,
            "Platform_Destek_Iade": 0.06,
        },
        "platform_boost": {
            ("yemeksepeti", "Teslimat_Hizi_Kurye"): 0.34,
        },
        "trend_drift": 0.02,
    },
    {
        "code": "BK-TAURUS",
        "name": "Burger King - Taurus AVM",
        "short_name": "Taurus AVM",
        "district": "Çankaya",
        "address": "Konya Yolu, Mevlana Blv. No:190, Taurus AVM, Çankaya / Ankara",
        "branch_type": "AVM İçi",
        "lat": 39.8902,
        "lng": 32.8165,
        "manager_email": "taurus@qsr.local",
        "manager_name": "Murat Kılıç",
        "review_target": 245,
        "base_staff": 15,
        "base_orders": 352,
        "base_prep": 14.2,
        "base_couriers": 5,
        # Anomaly in Urun_Lezzet_Hijyen alongside ROA
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.27,
            "Sicaklik_Tazelik_Paketleme": 0.28,
            "Teslimat_Hizi_Kurye": 0.13,
            "Urun_Lezzet_Hijyen": 0.21,
            "Fiyat_Porsiyon_Deger": 0.10,
            "Platform_Destek_Iade": 0.06,
        },
        "platform_boost": {},
        "trend_drift": 0.02,
    },
    {
        "code": "BK-ARMADA",
        "name": "Burger King - Armada AVM",
        "short_name": "Armada AVM",
        "district": "Çankaya",
        "address": "Dumlupınar Blv., Armada AVM Kat:3, Söğütözü / Ankara",
        "branch_type": "AVM İçi",
        "lat": 39.9136,
        "lng": 32.8075,
        "manager_email": "armada@qsr.local",
        "manager_name": "Gizem Aksoy",
        "review_target": 260,
        "base_staff": 16,
        "base_orders": 374,
        "base_prep": 14.5,
        "base_couriers": 6,
        # High Sicaklik/Paket + Fiyat/Porsiyon
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.29,
            "Sicaklik_Tazelik_Paketleme": 0.36,
            "Teslimat_Hizi_Kurye": 0.14,
            "Urun_Lezzet_Hijyen": 0.09,
            "Fiyat_Porsiyon_Deger": 0.17,
            "Platform_Destek_Iade": 0.07,
        },
        "platform_boost": {},
        "trend_drift": 0.01,
    },
    {
        "code": "BK-NEXTLEVEL",
        "name": "Burger King - Next Level AVM",
        "short_name": "Next Level AVM",
        "district": "Çankaya",
        "address": "Kızılırmak Mah., Dumlupınar Blv. No:3, Next Level AVM, Çankaya / Ankara",
        "branch_type": "AVM İçi",
        "lat": 39.9120,
        "lng": 32.8118,
        "manager_email": "nextlevel@qsr.local",
        "manager_name": "Onur Koç",
        "review_target": 220,
        "base_staff": 16,
        "base_orders": 325,
        "base_prep": 12.4,
        "base_couriers": 6,
        # Balanced normal branch
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.21,
            "Sicaklik_Tazelik_Paketleme": 0.21,
            "Teslimat_Hizi_Kurye": 0.11,
            "Urun_Lezzet_Hijyen": 0.07,
            "Fiyat_Porsiyon_Deger": 0.09,
            "Platform_Destek_Iade": 0.05,
        },
        "platform_boost": {},
        "trend_drift": -0.02,
    },
    {
        "code": "BK-KENTPARK",
        "name": "Burger King - Kentpark AVM",
        "short_name": "Kentpark AVM",
        "district": "Çankaya",
        "address": "Eskişehir Yolu 7. km, Kentpark AVM Kat:2, Çankaya / Ankara",
        "branch_type": "AVM İçi",
        "lat": 39.9094,
        "lng": 32.7755,
        "manager_email": "kentpark@qsr.local",
        "manager_name": "Elif Şen",
        "review_target": 255,
        "base_staff": 16,
        "base_orders": 362,
        "base_prep": 13.8,
        "base_couriers": 6,
        # Elevated Platform/Iade anomaly + mid order accuracy
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.26,
            "Sicaklik_Tazelik_Paketleme": 0.24,
            "Teslimat_Hizi_Kurye": 0.13,
            "Urun_Lezzet_Hijyen": 0.08,
            "Fiyat_Porsiyon_Deger": 0.09,
            "Platform_Destek_Iade": 0.15,
        },
        "platform_boost": {},
        "trend_drift": 0.01,
    },
    {
        "code": "BK-BILKENT",
        "name": "Burger King - Bilkent",
        "short_name": "Bilkent",
        "district": "Çankaya",
        "address": "Bilkent Bulvarı, Bilkent Center, Çankaya / Ankara",
        "branch_type": "Üniversite / Kampüs Çevresi",
        "lat": 39.8828,
        "lng": 32.7579,
        "manager_email": "bilkent@qsr.local",
        "manager_name": "Kerem Yılmaz",
        "review_target": 235,
        "base_staff": 17,
        "base_orders": 318,
        "base_prep": 11.5,
        "base_couriers": 7,
        # Role-model benchmark branch
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.16,
            "Sicaklik_Tazelik_Paketleme": 0.17,
            "Teslimat_Hizi_Kurye": 0.08,
            "Urun_Lezzet_Hijyen": 0.05,
            "Fiyat_Porsiyon_Deger": 0.07,
            "Platform_Destek_Iade": 0.04,
        },
        "platform_boost": {},
        "trend_drift": -0.03,
    },
    {
        "code": "BK-PANORA",
        "name": "Burger King - Panora AVM",
        "short_name": "Panora AVM",
        "district": "Çankaya",
        "address": "Oran Mah., Turan Güneş Blv. No:187, Panora AVM, Çankaya / Ankara",
        "branch_type": "AVM İçi",
        "lat": 39.8532,
        "lng": 32.8492,
        "manager_email": "panora@qsr.local",
        "manager_name": "Buse Erdem",
        "review_target": 225,
        "base_staff": 17,
        "base_orders": 304,
        "base_prep": 11.2,
        "base_couriers": 6,
        # Top benchmark store
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.14,
            "Sicaklik_Tazelik_Paketleme": 0.15,
            "Teslimat_Hizi_Kurye": 0.07,
            "Urun_Lezzet_Hijyen": 0.04,
            "Fiyat_Porsiyon_Deger": 0.06,
            "Platform_Destek_Iade": 0.03,
        },
        "platform_boost": {},
        "trend_drift": -0.02,
    },
    {
        "code": "BK-CAYYOLU",
        "name": "Burger King - Çayyolu 8. Cadde",
        "short_name": "Çayyolu 8. Cd.",
        "district": "Çankaya",
        "address": "Prof. Dr. Ahmet Taner Kışlalı Mah., 8. Cd. No:179/4, Çayyolu, Çankaya / Ankara",
        "branch_type": "Merkezi Cadde",
        "lat": 39.8878,
        "lng": 32.6942,
        "manager_email": "cayyolu@qsr.local",
        "manager_name": "Serkan Yalçın",
        "review_target": 230,
        "base_staff": 16,
        "base_orders": 298,
        "base_prep": 11.7,
        "base_couriers": 6,
        # Healthy suburban store
        "cat_probs": {
            "Siparis_Dogrulugu_Eksik": 0.17,
            "Sicaklik_Tazelik_Paketleme": 0.18,
            "Teslimat_Hizi_Kurye": 0.10,
            "Urun_Lezzet_Hijyen": 0.06,
            "Fiyat_Porsiyon_Deger": 0.07,
            "Platform_Destek_Iade": 0.04,
        },
        "platform_boost": {},
        "trend_drift": -0.01,
    },
]

ACTIVE_MONTHS = [
    ("2026-04", 30),
    ("2026-05", 31),
    ("2026-06", 30),
    ("2026-07", 31),
    ("2026-08", 31),
    ("2026-09", 30),
    ("2026-10", 31),
    ("2026-11", 21),
]

# Authentic Turkish delivery-app fragments modeled directly on our 811 real reviews!
# Each entry: (sub_issue, fragment_text, mentioned_products, severity)
NEGATIVE_FRAGMENTS: dict[str, list[tuple[str, str, list[str], str]]] = {
    "Siparis_Dogrulugu_Eksik": [
        ("yanlis_urun_ikame", "1lt kola yerine kutu ice tea göndermişler", ["Kola", "İce Tea"], "medium"),
        ("yanlis_urun_ikame", "milkshake yoktu diye haber vermeden fanta koymuşlar", ["Milkshake", "Fanta"], "medium"),
        ("yanlis_urun_ikame", "çubuk patates istedim tırtıklı patates gelmiş", ["Patates Kızartması", "Tırtıklı Patates"], "low"),
        ("yanlis_urun_ikame", "whopper menü söyledim big king gelmiş", ["Whopper", "Big King"], "high"),
        ("yanlis_urun_ikame", "dondurma yerine sufle yollamışlar kimse aramadı bile", ["Dondurma", "Sufle"], "medium"),
        ("yanlis_urun_ikame", "kola zero seçmiştim normal kola geldi", ["Kola"], "low"),
        ("yanlis_urun_ikame", "tavukburger yerine sade hamburger göndermişler", ["Tavukburger", "Hamburger"], "medium"),
        ("yanlis_urun_ikame", "ekstra ücret ödediğim büyük boy patates küçük gelmiş", ["Patates Kızartması"], "medium"),
        ("eksik_sos", "parasıyla aldığım ranch ve barbekü soslar yine yoktu", ["Ranch Sos", "Sos"], "low"),
        ("eksik_sos", "ballı hardal ve sarımsaklı mayonez eklemiştim hiçbiri konmamış", ["Ballı Hardal Sos", "Mayonez", "Sos"], "low"),
        ("eksik_sos", "ketçap mayonez bile koymamışlar", ["Ketçap", "Mayonez", "Sos"], "low"),
        ("eksik_sos", "ekstra acı sos istedim gelmedi", ["Acı Sos", "Sos"], "low"),
        ("eksik_sos", "sosları unutmuşlar yine", ["Sos"], "low"),
        ("not_okunmamis", "soğansız ve turşusuz yazdım notu hiç okumamışlar", ["Hamburger"], "medium"),
        ("not_okunmamis", "not kısmına peynir ekleyin dedim yapılmamış", ["Hamburger"], "low"),
        ("not_okunmamis", "çocuk menüsünde kız oyuncağı istedim erkek oyuncağı gelmiş", ["Çocuk Menüsü", "Oyuncak"], "low"),
        ("not_okunmamis", "sipariş notuna hiç bakılmadan hazırlanmış", ["Hamburger"], "medium"),
        ("eksik_ana_urun", "ikili burger menü söyledim tek hamburger geldi", ["Hamburger"], "high"),
        ("eksik_ana_urun", "siparişteki whopper tamamen eksikti", ["Whopper"], "high"),
        ("eksik_ana_urun", "üçlü menüden bir burger çıkmadı", ["Burger"], "high"),
        ("eksik_yan_urun_patates", "büyük boy patates kızartması paketten çıkmadı", ["Patates Kızartması"], "medium"),
        ("eksik_yan_urun_patates", "ekstra soğan halkası söylemiştik göndermemişler", ["Soğan Halkası"], "medium"),
        ("eksik_yan_urun_patates", "nugget ve patates eksik geldi", ["Nugget", "Patates Kızartması"], "medium"),
        ("eksik_icecek", "menüdeki içecekler teslim edilmedi", ["İçecek"], "medium"),
        ("eksik_icecek", "ek ücret ödediğim kola gelmemiş", ["Kola"], "medium"),
        ("eksik_urun", "sipariş eksik geldi yine kontrol edilmeden paketlenmiş", [], "medium"),
        ("eksik_urun", "neredeyse yarısı eksik geldi paketin", [], "high"),
    ],
    "Sicaklik_Tazelik_Paketleme": [
        ("soguk_teslimat", "yemek buz gibiydi", ["Hamburger"], "medium"),
        ("soguk_teslimat", "hamburger ve patatesler tamamen soğumuştu", ["Hamburger", "Patates Kızartması"], "medium"),
        ("soguk_teslimat", "buz gibi geldi resmen ısıtıp yemek zorunda kaldık", ["Hamburger"], "medium"),
        ("soguk_teslimat", "patatesler soğuk ve yumuşamıştı", ["Patates Kızartması"], "low"),
        ("soguk_teslimat", "sipariş ılık bile değildi buz gibiydi", [], "medium"),
        ("bayat_lastik_urun", "patatesler lastik gibiydi hiç taze değildi", ["Patates Kızartması"], "medium"),
        ("bayat_lastik_urun", "burger ekmeği bayat ve kuruydu", ["Hamburger"], "medium"),
        ("bayat_lastik_urun", "soğan halkaları hamurlaşmış ve bayattı", ["Soğan Halkası"], "low"),
        ("dokulmus_daginik_paket", "kola paketin içine dökülmüş her şey ıslanmıştı", ["Kola"], "high"),
        ("dokulmus_daginik_paket", "paketin içi tamamen dağılmış ezilmiş halde geldi", [], "medium"),
        ("dokulmus_daginik_paket", "içecek devrilmiş patates kutusu sırılsıklamdı", ["İçecek", "Patates Kızartması"], "high"),
        ("sicak_icecek", "soğuk kola ile sıcak burgeri aynı poşete koymuşlar kola ısınmış", ["Kola", "Hamburger"], "low"),
        ("ozensiz_paketleme", "poşet ağzı açık ve özensiz paketlenmişti", [], "medium"),
    ],
    "Teslimat_Hizi_Kurye": [
        ("gec_teslimat", "1 saatten fazla bekledik çok geç geldi", [], "medium"),
        ("gec_teslimat", "teslimat süresi sürekli ertelendi 70 dakikada geldi", [], "medium"),
        ("gec_teslimat", "çok geç geldi sipariş", [], "low"),
        ("gec_teslimat", "55 dakikada ancak teslim edildi", [], "medium"),
        ("gec_teslimat", "yakın mesafe olmasına rağmen 1 saat sürdü", [], "medium"),
        ("gec_teslimat", "kurye çıkışı çok gecikti", [], "medium"),
        ("kurye_olumsuz", "kurye adresi bulamadı arayıp aşağı inmemi istedi", [], "medium"),
        ("kurye_olumsuz", "kurye zili çalmadan kapıya bırakıp gitmiş", [], "medium"),
        ("siparis_teslim_edilmedi", "sistemde teslim edildi görünüyor ama sipariş ortada yok", [], "high"),
    ],
    "Urun_Lezzet_Hijyen": [
        ("lezzet_olumsuz", "hamburgerin tadı çok kötüydü yiyemedik", ["Hamburger"], "medium"),
        ("lezzet_olumsuz", "patatesler aşırı yağ çekmişti tadı bozuktu", ["Patates Kızartması"], "medium"),
        ("lezzet_olumsuz", "lezzeti eskiye göre çok düşmüş", ["Hamburger"], "low"),
        ("pisme_malzeme_sorunu", "tavuğun içi tam pişmemiş çiğ kalmıştı", ["Tavuk Burger"], "high"),
        ("pisme_malzeme_sorunu", "köfte yanık ve kupkuruydu", ["Whopper"], "high"),
        ("pisme_malzeme_sorunu", "burgerin içinde sos neredeyse hiç yoktu kupkuru", ["Big King"], "low"),
        ("pisme_malzeme_sorunu", "patatesler çiğ gibiydi tam kızarmamış", ["Patates Kızartması"], "medium"),
        ("hijyen_sorunu", "paketin içinden saç çıktı midem bulandı", [], "high"),
        ("hijyen_sorunu", "yağ kokusu çok ağırdı bayat yağda kızartılmış gibi", ["Patates Kızartması"], "high"),
    ],
    "Fiyat_Porsiyon_Deger": [
        ("fiyat_deger_olumsuz", "bu fiyata bu hizmet hiç değmez", [], "low"),
        ("fiyat_deger_olumsuz", "verdiğimiz paraya yazık oldu", [], "low"),
        ("fiyat_deger_olumsuz", "ekstra para verip aldığımız ürünler gelmeyince anlamı kalmıyor", [], "medium"),
        ("porsiyon_kucuk", "büyük boy dedikleri patates yarım kutu geldi", ["Patates Kızartması"], "low"),
        ("porsiyon_kucuk", "burgerler iyice küçülmüş doymadım", ["Hamburger"], "low"),
        ("porsiyon_kucuk", "patates porsiyonu aşırı azdı", ["Patates Kızartması"], "low"),
    ],
    "Platform_Destek_Iade": [
        ("iade_destek_sorunu", "eksik ürün için canlı desteğe bağlanamadım iade alamadım", [], "medium"),
        ("iade_destek_sorunu", "müşteri hizmetleri yardımcı olmadı boşuna uğraştık", [], "medium"),
        ("iptal_durum_sorunu", "uygulamada hala hazırlanıyor yazıyordu iptal de edemedik", [], "medium"),
        ("iptal_durum_sorunu", "siparişi haber vermeden iptal ettiler", [], "high"),
        ("destek_ulasilamiyor", "şubeyi aradım telefon açan yok kimseye ulaşılamıyor", [], "medium"),
    ],
}

POSITIVE_REVIEWS: list[tuple[str, list[str], float]] = [
    ("gayet güzel", [], 5.0),
    ("Güzeldi", [], 5.0),
    ("Çok lezzetli ve sıcaktı", ["Hamburger"], 5.0),
    ("Hızlı ve eksiksiz geldi tesekkürler", [], 5.0),
    ("sıcak ve taze geldi elinize sağlık", ["Hamburger", "Patates Kızartması"], 5.0),
    ("patatesler çıtır çıtırdı whopper da sıcaktı", ["Patates Kızartması", "Whopper"], 5.0),
    ("notlara dikkat edilmiş her şey eksiksizdi teşekkürler", [], 5.0),
    ("sürekli sipariş verdiğim şube hiç üzmedi", [], 5.0),
    ("kurye çok hızlı getirdi yemek sıcacıktı", [], 5.0),
    ("soslar eksiksiz geldi burger sıcak ve lezzetliydi", ["Sos", "Hamburger"], 5.0),
    ("fena değil", [], 4.0),
    ("güzeldi ama patates biraz ılıktı", ["Patates Kızartması"], 4.0),
    ("hızlı geldi teşekkürler", [], 5.0),
    ("gayet sıcak geldi memnun kaldım", [], 5.0),
    ("big king ve soğan halkası çok iyiydi", ["Big King", "Soğan Halkası"], 5.0),
    ("beklediğimden hızlı ulaştı her şey tamdı", [], 5.0),
    ("sipariş tam ve sıcaktı kurye arkadaşa teşekkürler", [], 5.0),
    ("lezzet ve sıcaklık gayet iyiydi", [], 4.7),
    ("tavukburger sıcak geldi soslar da tamdı", ["Tavukburger", "Sos"], 5.0),
    ("iyiydi sadece ketçap biraz azdı", ["Ketçap"], 4.0),
    ("hızlı teslimat sıcak ürün teşekkür ederim", [], 5.0),
    ("yorumlara bakıp çekinmiştim ama gayet sıcak ve eksiksiz geldi", [], 5.0),
    ("standart burger king kalitesi hızlı geldi", [], 4.3),
    ("paketleme düzgündü içecek dökülmemişti", ["İçecek"], 4.7),
]

JOINERS = [", ", ". ", " ayrıca ", " bir de ", " üstüne "]
SHORT_OPENERS = [
    "",
    "",
    "",
    "",
    "Maalesef ",
    "Yine aynı sorun, ",
    "Gerçekten şaka gibi, ",
    "Bu şubeden kaçıncı siparişim ",
    "Her seferinde ",
]
SHORT_CLOSERS = [
    "",
    "",
    "",
    "",
    "",
    ".",
    " biraz özen lütfen",
    " bir daha söylemem",
    " dikkat edilmeli",
    " yazık gerçekten",
]


def _pick_rating(platform: str, neg_count: int, has_high: bool, rng: random.Random) -> float:
    if platform == "yemeksepeti":
        if neg_count == 0:
            return rng.choices([5.0, 4.0], weights=[72, 28])[0]
        if has_high or neg_count >= 2:
            return rng.choices([1.0, 2.0], weights=[82, 18])[0]
        return rng.choices([1.0, 2.0, 3.0], weights=[55, 30, 15])[0]
    else:
        # Trendyol & Migros 1/3-step ratings
        if neg_count == 0:
            return rng.choices([5.0, 4.7, 4.3, 4.0], weights=[45, 22, 18, 15])[0]
        if has_high or neg_count >= 2:
            return rng.choices([1.0, 1.3, 1.7, 2.0], weights=[52, 20, 16, 12])[0]
        return rng.choices([1.3, 1.7, 2.0, 2.3, 2.7, 3.0, 3.3], weights=[18, 18, 22, 14, 12, 10, 6])[0]


def generate_expansion_dataset(start_code_num: int = 812, seed: int = 20261206) -> tuple[list[dict[str, Any]], dict[str, dict[str, tuple[int, int, float, int]]]]:
    """
    Returns:
      - reviews_list: list of review dicts ready to insert into DB
      - telemetry_map: {branch_code: {month_key: (staff, daily_orders, avg_prep, couriers)}}
    """
    rng = random.Random(seed)
    reviews_out: list[dict[str, Any]] = []
    telemetry_map: dict[str, dict[str, tuple[int, int, float, int]]] = {}
    rev_num = start_code_num

    # Realistic platform share mirroring our 811 real reviews (~54% YS, ~28% Trendyol, ~18% Migros)
    platform_keys = ["yemeksepeti", "trendyol", "migros"]
    platform_weights = [0.54, 0.28, 0.18]

    for b in EXPANSION_BRANCHES:
        code = b["code"]
        telemetry_map[code] = {}

        # Generate calibrated monthly operational telemetry with realistic seasonal & staffing drift
        month_weights = [0.95, 1.05, 1.05, 0.95, 1.15, 1.35, 1.25, 1.25]
        for idx, (ym, _days) in enumerate(ACTIVE_MONTHS):
            seasonal = 1.0 + (idx - 3.5) * 0.015 + rng.uniform(-0.04, 0.04)
            # Slight staffing dip in busy autumn months for high-load branches
            staff_delta = rng.choice([-1, 0, 0, 1]) if b["base_orders"] < 380 else rng.choice([-1, 0, 0])
            staff = max(10, b["base_staff"] + staff_delta)
            daily_orders = int(round(b["base_orders"] * seasonal * (0.94 + month_weights[idx] * 0.05)))
            load_factor = (daily_orders / staff) / (b["base_orders"] / b["base_staff"])
            prep = round(max(9.5, b["base_prep"] * (0.85 + 0.15 * load_factor) + rng.uniform(-0.4, 0.5)), 1)
            couriers = max(3, b["base_couriers"] + rng.choice([0, 0, 0, 1 if idx >= 5 else 0]))
            telemetry_map[code][ym] = (staff, daily_orders, prep, couriers)

        # Distribute branch's target reviews across 8 months
        total_w = sum(month_weights)
        target = b["review_target"]
        for m_idx, (ym, max_day) in enumerate(ACTIVE_MONTHS):
            m_count = max(14, int(round(target * (month_weights[m_idx] / total_w))))
            # Drift over time (positive drift = worsening in recent months, negative = improving)
            drift_mult = 1.0 + ((m_idx - 3.5) / 4.0) * b["trend_drift"] * 3.0
            # Couple complaint probability slightly with that month's operational load!
            staff_m, orders_m, _prep_m, _cour_m = telemetry_map[code][ym]
            ops_ratio = (orders_m / staff_m) / (b["base_orders"] / b["base_staff"])
            load_mult = 0.85 + 0.15 * ops_ratio

            for _ in range(m_count):
                platform = rng.choices(platform_keys, weights=platform_weights, k=1)[0]
                day = rng.randint(1, max_day)
                r_date = f"{ym}-{day:02d}"

                # Sample negative categories for this review
                triggered_cats: list[str] = []
                for cat, base_p in b["cat_probs"].items():
                    boost = b["platform_boost"].get((platform, cat), 0.0)
                    eff_p = min(0.88, max(0.01, (base_p + boost) * drift_mult * load_mult))
                    if rng.random() < eff_p:
                        triggered_cats.append(cat)

                # Realistic cap at 3 categories per review (matching real dist)
                if len(triggered_cats) > 3:
                    rng.shuffle(triggered_cats)
                    triggered_cats = triggered_cats[:3]

                # Natural co-occurrence: late delivery often mentions cold food too
                if (
                    "Teslimat_Hizi_Kurye" in triggered_cats
                    and "Sicaklik_Tazelik_Paketleme" not in triggered_cats
                    and rng.random() < 0.32
                ):
                    triggered_cats.append("Sicaklik_Tazelik_Paketleme")

                aspects: list[dict[str, str]] = []
                products: set[str] = set()
                severities: list[str] = []

                if not triggered_cats:
                    pos_text, pos_prods, base_pos_r = rng.choice(POSITIVE_REVIEWS)
                    # Add natural variation so identical positive phrases aren't overly repeated
                    suffix = rng.choices(["", "!", " 👍", " tavsiye ederim", " devam böyle"], weights=[55, 15, 10, 10, 10])[0]
                    text = pos_text + suffix
                    products.update(pos_prods)
                    rating = _pick_rating(platform, 0, False, rng)
                    if base_pos_r < 4.5 and rating > 4.7:
                        rating = 4.0 if platform == "yemeksepeti" else 4.3
                    aspects.append({
                        "category": "Urun_Lezzet_Hijyen",
                        "sentiment": "positive",
                        "sub_issue": "genel_memnuniyet",
                        "rationale_quote": pos_text,
                    })
                    sev = "low"
                else:
                    parts: list[str] = []
                    for cat in triggered_cats:
                        sub, frag, prods, f_sev = rng.choice(NEGATIVE_FRAGMENTS[cat])
                        parts.append(frag)
                        products.update(prods)
                        severities.append(f_sev)
                        aspects.append({
                            "category": cat,
                            "sentiment": "negative",
                            "sub_issue": sub,
                            "rationale_quote": frag,  # Exact verbatim substring guaranteed!
                        })

                    opener = rng.choice(SHORT_OPENERS) if len(parts) == 1 else rng.choices(["", "Maalesef ", "Yine "], weights=[70, 15, 15])[0]
                    closer = rng.choice(SHORT_CLOSERS)
                    body = parts[0]
                    for nxt in parts[1:]:
                        body += rng.choice(JOINERS) + nxt
                    text = f"{opener}{body}{closer}".strip()
                    has_high = "high" in severities
                    sev = "high" if has_high else ("medium" if "medium" in severities else "low")
                    rating = _pick_rating(platform, len(triggered_cats), has_high, rng)

                reviews_out.append({
                    "review_code": f"REV-{rev_num:04d}",
                    "branch_code": code,
                    "platform": platform,
                    "review_date": r_date,
                    "month_key": ym,
                    "rating": rating,
                    "text": text,
                    "severity_flag": sev,
                    "mentioned_products": sorted(products),
                    "aspects": aspects,
                    "data_origin": "synthetic",
                })
                rev_num += 1

    return reviews_out, telemetry_map
