# QSR Operasyonel Karar Destek Sistemi (v2)

Çok kaynaklı dijital müşteri geri bildirimlerinden (Yemeksepeti, Trendyol Yemek, Migros Yemek) **sorun merkezli bölgesel izleme**, **şube bazlı kök neden & operasyonel çapraz analiz** ve **geri beslemeli yönetici onay süreci** sunan tam yığın (Full-Stack) Karar Destek Sistemi.

## Mimari & Klasör Yapısı

```text
qsr-kds/
├── data/          # 811 gerçek yorum (KVKK anonim) & 1.473 doğrulanmış ABSA kaydı
├── pipeline/      # Ham veri ayrıştırma ve ABSA doğrulama betikleri
├── backend/       # FastAPI + SQLAlchemy + SQLite (PostgreSQL hazır) + JWT RBAC
└── frontend/      # React 19 + TypeScript + Tailwind CSS + Apache ECharts + TanStack Table + Leaflet
```

## Kurulum ve Çalıştırma

### 1. Veritabanını Başlat / Sıfırla (Seed)
```bash
backend/.venv/bin/python backend/seed.py --reset
```

### 2. Backend API'yi Başlat (Port 8000)
```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --port 8000
```

### 3. Frontend'i Başlat (Port 5173)
```bash
cd frontend
npm run dev
```

Tarayıcıdan `http://localhost:5173` adresini açın.

## Rol Tabanlı Test Hesapları (Şifre: `123456`)

| Rol | E-posta | Yetki Kapsamı |
|---|---|---|
| **Grup Müdürü (Bölge)** | `mudur@qsr.local` | Sorun Merkezi, Şube Kök Neden & Operasyon Analizi, Süreç Başlatma & Onay/Revizyon |
| **Şube Müdürü (Cebeci)** | `cebeci@qsr.local` | Yalnızca Cebeci şubesi özeti ve şubesine atanan aksiyon süreçleri |
| **Şube Müdürü (Saraçoğlu)** | `saracoglu@qsr.local` | Yalnızca Saraçoğlu şubesi özeti ve bekleyen saha geri bildirimleri |
| **Şube Müdürü (Remzi Oğuz Arık)** | `remzi@qsr.local` | Yalnızca Remzi Oğuz Arık şubesi özeti ve atanan süreçler |
| **Sistem Analisti** | `analist@qsr.local` | Anomali/kural eşikleri, şube operasyon verileri ve ABSA etiket doğrulama |

## Eski Sürüme (v1 Astryx) Dönüş

Eski prototip yerel git etiketiyle korunmaktadır:
```bash
git checkout v1-astryx-baseline
```
Tekrar güncel sürüme dönmek için:
```bash
git checkout main
```
