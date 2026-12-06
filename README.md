# QSR Operasyonel Karar Destek Sistemi (Bitirme Projesi MVP)

Çok şubeli hızlı servis restoran (QSR) zincirleri için çok kaynaklı müşteri yorumlarından **Yön Odaklı Duygu Analizi (ABSA)**, **Açıklanabilir Yapay Zekâ (XAI)** ve **kural tabanlı Kelley kök neden ayrımı** ile operasyonel karar destek sistemi.

---

## Klasör Yapısı

```text
qsr-kds/
├── README.md                          # Bu rehber (klasör haritası ve komutlar)
├── docs/
│   └── METODOLOJI_VE_KAYNAKLAR.md     # Tez metodolojisi, kurallar ve 9 kaynak eşlemesi
├── data/
│   ├── 01_raw/                        # Platformlardan toplanan ham yorum (.txt) dosyaları
│   ├── 02_processed/
│   │   ├── reviews_clean.csv          # Temizlenmiş, KVKK anonim, 811 gerçek yorum (5 alan)
│   │   └── reviews_absa.json          # ABSA + XAI (7 kategori + birebir alıntı) çıktısı
│   ├── 03_catalog/
│   │   └── action_catalog.json        # 16 maddelik kaynaklı ve sayfa numaralı çözüm kataloğu
│   ├── 04_validation/
│   │   ├── gold_labels_todo.json      # Elle etiketlenecek 66 tabakalı doğrulama örneği
│   │   └── evaluation_metrics.json    # SemEval-2016 micro-F1 & Accuracy ölçüm çıktısı
│   └── archive/
│       └── absa_batches/              # ABSA işleme ara dosyaları (in_01..10, out_01..10)
├── pipeline/                          # Sıralı Python veri & analitik hattı
│   ├── 01_parse_raw_reviews.py        # 01_raw -> 02_processed/reviews_clean.csv
│   ├── 02_prepare_batches_and_gold.py # Batch & 66 tabakalı örnek oluşturur
│   ├── 03_validate_and_merge_absa.py  # Batch doğrulama + birleştirme -> reviews_absa.json
│   ├── 04_label_gold_cli.py           # Terminalde hızlı 66 örnek etiketleme aracı
│   ├── 05_evaluate_absa.py            # SemEval-2016 micro-F1 & Accuracy hesabı
│   └── 06_build_analytics.py          # Aylık baz/anomali + Kelley teşhis -> src/data/kds_bundle.json
└── src/                               # Mobil-öncelikli React 19 + Meta Astryx Web Uygulaması
    ├── App.tsx                        # Ana kabuk ve 3 ekran yönlendirmesi
    ├── components/                    # TopBar, HighlightQuote
    ├── screens/                       # MonitoringScreen, DiagnosisScreen, KanbanScreen
    ├── state/                         # useKdsState (Rol, HITL, Kanban, localStorage)
    ├── types/                         # kds.ts TypeScript şemaları
    └── data/kds_bundle.json           # Arayüzün okuduğu hazır analitik paket
```

---

## Hızlı Çalıştırma Komutları

### Web Uygulamasını Başlat
```bash
npm run dev
```
Ardından tarayıcıda `http://localhost:5173` adresini açın.

### Veri Hattını Yeniden Çalıştır (Yeni şube veya gold-label eklendiğinde)
```bash
python3 pipeline/01_parse_raw_reviews.py
python3 pipeline/05_evaluate_absa.py
python3 pipeline/06_build_analytics.py
```

### 66 Tabakalı Doğrulama Örneğini Elle Etiketle
```bash
python3 pipeline/04_label_gold_cli.py
```

### Üretim Derlemesi & Astryx Kalite Kontrolü
```bash
npm run build
npx astryx doctor --built .
```
