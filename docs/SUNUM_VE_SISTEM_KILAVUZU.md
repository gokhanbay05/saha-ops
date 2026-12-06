# QSR Operasyonel Paneli — Kişisel Sunum ve Sistem Kılavuzu (Grup Müdürü Odaklı MVP)

> **Amaç:** Sunuma girmeden önce uygulamadaki her grafiği, her sayıyı, her kararı, her kaynağın sayfa numarasını ve hangi özelliklerin bilinçli olarak sonraki aşamaya bırakıldığını tek seferde netleştirmek.

---

## 1. Arayüzde Gördüğün Her Parça Ne Anlama Geliyor?

Uygulama (`http://localhost:5173/`) tek bir kullanıcının — **Grup Müdürü'nün** — günlük karar akışına göre **3 sade ekrandan** oluşur:
**`1. Genel Bakış`** *(Sorunu gör)* → **`2. Sorun İncele & Çözüm`** *(Nedenini anla & çözüm seç)* → **`3. Görev Takibi`** *(Verilen görevi izle)*

### Ekran 1 — `1. Genel Bakış`
1. **Şube & Platform Filtreleri:** Tek şube ya da tek platform (`Yemeksepeti / Trendyol / Migros`) seçtiğinde 4 özet kartı, 2 grafik ve tablo anlık güncellenir.
2. **4 Özet Kartı:**
   - **Toplam Yorum (`811`):** 3 şubeden toplanıp KVKK uyumlu anonimleştirilen gerçek yorum sayısı.
   - **Ortalama Puan (`2.30 / 5`):** Seçili kapsamdaki ağırlıklı yıldız puanı ortalaması.
   - **Öncelikli Şube Sorunu (`3`):** Bölge ortalamasından **+4 puan** ve üzeri kötü ayrışan acil hücre sayısı.
   - **Acil Müşteri Şikâyeti (`139`):** Hijyen, alerjen ihlali, kayıp sipariş veya ağır öfke içeren ve aynı gün müşteriyle iletişime geçilmesi gereken kayıtlar (CRM).
3. **Grafik 1 — En Çok Şikâyet Edilen Konular (Yatay Çubuk Grafik):** Hangi konuda kaç olumsuz yorum olduğunu büyükten küçüğe tek bakışta gösterir (*Sipariş/Eksik*, *Sıcaklık/Paket*, *Hız/Kurye*…).
4. **Grafik 2 — Şube ve Platforma Göre Puanlar (Gruplu Çubuk Grafik):** Her şubenin Yemeksepeti (`~1.7–1.8★`), Trendyol (`~2.6–3.2★`) ve Migros (`~3.3–3.6★`) puanlarını yan yana kıyaslar.
5. **Şube × Konu Karşılaştırma Tablosu:**
   - Her hücre = `(o şubede o konudaki şikâyet / şubenin toplam yorumu) × 100`. En altta **Bölge Ortalaması** bulunur.
   - **Kırmızı nokta (`Ortalamadan kötü`, örn. `+8.8p`):** Şube kendi komşularından `+4 puan` veya daha kötü → *"Bu şubeye odaklan!"* (18 hücrede 3 hücre: Cebeci Sipariş, Saraçoğlu Hız/Kurye, Remzi Lezzet/Hijyen).
   - **Siyah/vurgu nokta (`3 şubede ortak yüksek`):** Bölge ortalaması `≥%25` ama şubeler arası fark küçük (`<4p`) → *"Tek şubenin suçu değil, 3 şubenin ortak sorunu"* (örn. Sıcaklık & Paketleme 3 şubede `%30.7–%36.4`).
   - Herhangi bir hücreye tıkla → Ekran 2'de o şube ve konunun detayına geçer.
6. **Grafik 3 — Aylık Olumsuz Yorum Trendi (Nis–Kas 2026):** Son 8 ayda 3 şubenin olumsuz yorum oranlarının seyri ve kesikli Bölge Ortalaması çizgisi.

### Ekran 2 — `2. Sorun İncele & Çözüm`
Üstteki seçiciden istediğin şube–konu vakasını seçersin (`[Öncelikli]` 3 vaka en üstte). 3 net alt-sekme vardır:
1. **`Teşhis ve Çözüm Önerileri`:**
   - **Sorun Kaynağı & Sorumlu Birim Kartı:** Sistemin kural tabanlı belirlediği kök neden ve sorumlu ekip:
     - *Şube İçi Operasyon Sorunu* → **Restoran Müdürü (Şube İçi)**
     - *Tekil Sipariş Platformu Sorunu* → **E-Ticaret Ekibi (Platform Yönetimi)**
     - *Bölge Geneli Ortak Sorun* → **Merkez Kalite Güvence & Tedarik**
     - *Geçici / Tekil Dalgalanma* → **Şimdilik İzleme (Acil Müdahale Yok)**
   - **3 Sade Kontrol Sütunu (Kelley Kriterleri):** *Diğer Şubelerde Durum (Uzlaşım)*, *Platform Dağılımı (Ayırt Edicilik)*, *Süreklilik (Tutarlılık)*.
   - **Platform Kırılımı + En Sık Görülen Şikâyet Detayları & Ürünler:** Temiz Türkçe alt-sorunlar (*Yanlış ürün / izinsiz değişim*, *Sipariş notu okunmamış*) ve sık geçen ürünler.
   - **Önerilen 3 Çözüm:** 16 maddelik kaynaklı katalogdan seçilen ilk 3 aksiyon. Her kartta kısa açıklama, 3 uygulama adımı, sayfa numaralı kaynak ve **`Görev Olarak Ata`** butonu.
2. **`Müşteri Yorumları (tüm gerçek sayı — örn. 237)`:**
   - O şube ve konudaki **tüm gerçek yorumları** canlı listeler (ilk 10 + **"Daha fazla yorum göster"** butonuyla tamamı gezilir).
   - Koyu ve tırnak içindeki (`“...”`) kısımlar yapay zekânın metinden birebir kopardığı kanıt alıntısıdır (XAI).
3. **`Acil Şikâyetler / CRM (139)`:**
   - Süreç iyileştirmesi gelecek haftaları düzeltirken, **dün mağdur olan** (hijyen, alerjen ihlali, kayıp sipariş, ağır öfke) müşteriye aynı gün ulaşıp telafi etmek için Müşteri İlişkileri Merkezi'ne ayrılan öncelikli liste (*TAB Gıda 2025, s. 107*).

### Ekran 3 — `3. Görev Takibi`
- Ekran 2'den onaylanan görevler **`Yapılacak` → `Uygulanıyor` → `Tamamlandı`** sütunlarında şube bazlı takip edilir.
- Aksiyon sonrası etki ölçümü (kapalı döngü) ve diğer rollerin yetki sınırları bilinçli olarak **sonraki aşamaya** bırakılmıştır.

---

## 2. Her Kararın ve Hesaplamanın Kaynağı (Sayfa Numaralarıyla)

| Karar / Hesaplama | Dayanak / Kaynak |
|---|---|
| **Kurumsal vaka & Grup Müdürü odağı** | TAB Gıda 2025 Faaliyet Raporu: 2.030 restoran (830 BK), 5 dijital kanal (**s. 46**), veri odaklı KDS vizyonu (**s. 4–5**), saha hiyerarşisi Grup Müdürü → Restoran Müdürü (**s. 20–21**), departmanlar (**s. 22–23, 60, 79, 107**). |
| **Yalnızca 5 halka açık alan + KVKK anonimleştirme** | Halka açık olmayan hiçbir kurumsal veri uydurulmadı; tüm kullanıcı adları temizlendi (**TAB Gıda 2025, s. 84**). |
| **3 şube × 3 platform, olumlu+olumsuz dengeli veri** | Kılıç & Uyanık (2026, Gastroia, **s. 20–21**) yalnızca Trendyol şikâyetlerine bakıp çoklu platform + olumlu/olumsuz dengeli veri önermiştir. |
| **7 operasyonel konu** | Kılıç & Uyanık (2026, **s. 18–20**) 3 ana tema + Wu et al. (2024, PLOS ONE, **Tablo 5 s. 12** OFD-SERV boyutları) + Pontiki et al. (2016, SemEval-2016, **s. 20–22**) sentezi. |
| **Birebir kanıt alıntısı (XAI)** | Lei, Barzilay & Jaakkola (2016, EMNLP, **s. 107–109**): kısa, tutarlı ve tek başına tahmini açıklayabilen birebir metin parçası. |
| **Aylık zaman penceresi (Nis–Kas 2026)** | *Veriye dayalı mühendislik kararımız:* Platformlar 1 aydan eski yorumlarda *"1 Ay Önce / 2 Ay Önce"* verdiği için haftalık pencere yapay yığılma (`W39=140`, `W36=1`) üretiyordu; aylık pencerede her ay `49–144` dengeli yorum var. |
| **Anomali (`+4p↑`) vs. 3 Şubede Ortak (`≥%25`)** | *Pilot kalibrasyonumuz:* Bölge ortalamasına göre `+4 puan` üstü tekil şube anomalisi; `≥%25` ortalamalı ama düşük sapmalı kategoriler 3 şubede ortak kronik sorun. *(Şube sayısı artınca Z-skor / IQR'a geçilecek.)* |
| **Kelley kök neden ayrımı (4 sınıf)** | Robbins & Judge (15. Baskı, 2022): Kelley Yükleme Kuramı (**Exhibit 6-1, s. 113–114**), Temel Yükleme Hatası (**s. 114**), Rastgelelik Hatası (**Exhibit 6-3, s. 118**); Schmitt (2014, **s. 1–3**) Kelley–Weiner istikrar köprüsü. |
| **16 maddelik kaynaklı aksiyon kataloğu** | **TAB Gıda 2025:** fiş sadeleştirme & kapalı kutu (**s. 47**), kök neden denetimi (**s. 82**), TAB Akademim (**s. 59–60**), E-Ticaret SLA (**s. 22–23, 46**), Kalite Güvence/Fasdat (**s. 60, 79**), CRM (**s. 107**). **Lefebvre et al. (2024, BFJ):** dış poşet kontrol listesi, güvenlik mührü (**s. 3042, 3045**) ve zaman damgalı mühür (Study 2, $a=-0.401, p=0.040$, **s. 3044–3045, 3050**). **Wu et al. (2024, PLOS ONE, s. 15):** görsel kontrol, sıcak-soğuk ayrışık ambalaj, hazırlık süresi takibi, kurye/çanta hijyen. **Bonfanti et al. (2023, BFJ, s. 174–178):** stok şeffaflığı ve ikame onayı. **Robbins & Judge (s. 118):** İzleme Listesi. |

---

## 3. Sonraki Planlarımız (Tarihsiz — Faz Bazlı)

- **Faz 1 — Model Doğrulama (SemEval-2016) ve Hata Analizi:**
  - `data/04_validation/gold_labels_todo.json` içinde hazır bekleyen 66 tabakalı örneğin (3 şube × 3 platform × 3 puan bandı) elle etiketlenmesi.
  - *Pontiki et al. (2016, s. 20–24)* protokolüne göre gerçek **Micro-F1** (kategori) ve **Accuracy** (duygu) skorlarının ölçülmesi ve hata analiziyle ironi/alt-sorun hassasiyetinin artırılması.
- **Faz 2 — Çoklu Rol Yetkilendirmesi ve Kapalı Döngü Etki İzleme:**
  - **Analist** (etiket doğrulama / HITL — *Robbins & Judge, s. 32*) ve **Restoran / Birim Sorumlusu** (yalnızca kendi şubesine/birimine atanan görevleri görüp kapatabileceği sade ekran) rollerinin gerçek yetki sınırlarıyla ayrıştırılması.
  - Tamamlanan aksiyonların etkisini izleyen kapalı döngü takip modülünün (yeni dönem verisiyle veya şeffaf simülasyon tasarımıyla) eklenmesi.
- **Faz 3 — Ölçeklendirme ve Deneysel Model Kıyaslaması:**
  - Veri setinin yeni şubeler ve güncel yorumlarla genişletilmesi; sabit `+4 puan` yerine **Z-skor / IQR** tabanlı istatistiksel anomali eşiklerine ve eşik duyarlılık analizine geçilmesi.
  - Aynı altın standart doğrulama setinde farklı model/prompt yaklaşımlarının (ör. *zero-shot vs. few-shot LLM* ve Türkçe dil modeli temel yaklaşımı) deneysel karşılaştırması.
