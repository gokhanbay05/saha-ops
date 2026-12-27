# saha · QSR Operasyonel Karar Destek Sistemi

Çok şubeli hızlı servis restoran (QSR) zincirleri için geliştirilmiş **çok kiracılı (multi-tenant)** operasyonel karar destek platformu. Sipariş platformlarından ve POS/KDS sistemlerinden gelen müşteri geri bildirimlerini haritada birleştirir, 3 boyutlu kök neden analizi yapar, yapay zekâ destekli aksiyon önerileri üretir ve sahadaki gerçek etkiyi canlı ölçerek tahmin modelini sürekli iyileştirir.

---

## Temel Özellikler

- **Çok Kiracılı (Multi-Tenant) İzole Mimari:** Hazır Demo ortamı (`qsr_kds.db`) ve `Kendi Markanı Kur` sihirbazıyla oluşturulan her kurum (`tenants/<marka>.db`) tamamen izole SQLite veritabanlarında çalışır.
- **Marka & Görünüm Özelleştirme:** Kurum adı, logo, vurgu rengi ve odak noktası ayarlanabilir buzlu cam kenar çubuğu arka planı.
- **Bölge Özeti & Canlı Harita:** MapLibre GL vektör harita, %100 oransal şube kıyaslama, Wilson %95 güven aralıklı platform trendleri ve performans tablosu.
- **3 Boyutlu Kök Neden Teşhisi (Kelley Modeli):** Sorunun *Şube İçi*, *Tek Platform Kaynaklı* veya *Bölge Geneli* olup olmadığını otomatik ayrıştırır; personel yükü ve hazırlık süresiyle çapraz analiz sunar.
- **Canlı Veri Akışı, Gemini ABSA & CSV Aktarımı:** Periyodik REST GET veri toplama, toplu Gemini ABSA etiketleme, Analist İnsan-Döngülü (Human-in-the-Loop) doğrulama ve geçmiş CSV yükleme.
- **Kapalı Devre AI Aksiyon & Öğrenen Etki Tahmini:** 6 SQL araçlı Gemini öneri motoru, seçili adımlara göre canlı Monte Carlo etki önizlemesi, 3 adımlı saha aksiyon döngüsü ve kapanışta otomatik Bayesyen model kalibrasyonu.
- **Puhu (Salt-Okunur Ekran Bağlamlı Asistan):** Yalnızca kullanıcının yetkili olduğu izole şirket ve şube verilerini okuyarak metodoloji ve canlı analiz sorularını yanıtlar.
- **Etkileşimli Rehber Tur:** Demo ortamında 3 rolü otomatik geçişlerle adım adım tanıtan `driver.js` turu.

---

## Kurulum ve Çalıştırma

### 1. Backend (FastAPI · Python 3.11+)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# backend/.env içine GEMINI_API_KEY ekleyin
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend (React 19 + TypeScript + Vite)
```bash
cd frontend
npm install
# İsteğe bağlı: frontend/.env içine VITE_MAPTILER_KEY ekleyin
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## Demo Hesapları (Şifre: `123456`)

| Rol | E-posta | Yetki Kapsamı |
|---|---|---|
| Grup Müdürü | `mudur@qsr.local` | Ankara Çankaya Bölgesi (15 şube, aksiyon onayı & AI) |
| Şube Müdürü (Cebeci) | `cebeci@qsr.local` | Yalnızca Cebeci şubesi, vardiya kadrosu & saha yanıtı |
| Şube Müdürü (Armada) | `armada@qsr.local` | Yalnızca Armada AVM şubesi |
| Veri Analisti | `analist@qsr.local` | Kural eşikleri, veri denetimi, ABSA doğrulama |
| Sistem Yöneticisi | `admin@qsr.local` | Tüm sistem yönetimi, veri kaynakları, ekip & marka |

---

## Proje Yapısı

```text
qsr-kds/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI giriş noktası & yaşam döngüsü
│   │   ├── tenants.py           # Şirket bazlı izole DB & e-posta yönlendirme
│   │   ├── analytics.py         # Kelley 3 boyutlu teşhis, Wilson GA & çapraz analiz
│   │   ├── absa_engine.py       # Gemini ABSA toplu sınıflandırıcı
│   │   ├── ai_advisor.py        # 6 SQL araçlı Gemini aksiyon motoru
│   │   ├── ai_assistant.py      # Salt-okunur Puhu asistanı
│   │   ├── simulation_engine.py # Monte Carlo tahmin & Bayesyen kalibrasyon
│   │   ├── ingestion_worker.py  # Periyodik 4 kaynaklı veri akışı işçisi
│   │   └── routers/             # REST API yönlendiricileri
│   └── seed.py                  # Demo veri tohumlama betiği
├── frontend/
│   └── src/
│       ├── api/                 # Fetch istemcisi & JWT yönetimi
│       ├── components/          # Untitled UI bileşenleri, grafikler & haritalar
│       ├── context/             # Auth, Brand, Theme, Toast, Tour
│       └── features/            # Auth/Landing, Issues, Diagnosis, Process, Portal, Analyst, Assistant
├── data/                        # Ham ve işlenmiş veri setleri
└── pipeline/                    # Çevrimdışı ABSA değerlendirme betikleri
```
