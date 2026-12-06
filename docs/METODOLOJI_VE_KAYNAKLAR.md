# Metodoloji, Kurallar ve Kaynak Eşleme Rehberi

Bu belge, projedeki her tasarım kararının **neden** ve **hangi akademik/kurumsal kaynağa** dayanarak alındığını özetler.

---

## 1. Zaman Penceresi ve "Normal vs. Anomali" Mantığı

### Neden Haftalık Değil Aylık Pencere?
Platformlar (Yemeksepeti, Trendyol) 30 günden eski yorumlarda kesin gün yerine *"1 Ay Önce"*, *"2 Ay Önce"* gibi göreli tarihler gösterir. Bunları haftaya çevirdiğimizde tüm yorumlar yapay olarak tek bir haftaya yığılır (`2026-W39` haftasında 140 yorum varken yan haftalarda 1–3 yorum kalır). **Aylık pencerede** (`Nis–Kas 2026`, son 8 ay) her ay 49–144 gerçek yorumla istatistiksel olarak dengeli dağılır.

### "Normal" Nasıl Tanımlanır? (İki Katmanlı Baz Çizgisi)
Çevrim içi yemek platformlarında kullanıcılar ağırlıklı şikâyet etmek için yorum yazdığından mutlak oranlar doğal olarak yüksektir. Her yüksek hücreyi kırmızı yapmak yerine **iki şeffaf baz çizgisi** kullanılır:

1. **Bölge İçi Göreli Baz (Peer Baseline — Sapma Tablosu):**
   - Her kategori için bölgedeki şubelerin ortalaması (`bölge_ortalaması`) normal referans çizgisidir.
   - `sapma = şube_oranı - bölge_ortalaması`
   - **Bölge Üstü Anomali (Kırmızı nokta):** `sapma ≥ +4,0 puan` → Şube kendi akranlarından belirgin biçimde kötüleşmiştir (pilot veride 18 hücreden yalnızca **3 hücre**: Cebeci Sipariş `+8,8p`, Saraçoğlu Teslimat `+4,9p`, Remzi Lezzet/Hijyen `+4,5p`).
   - **Bölge Geneli Kronik (Mavi/Vurgu nokta):** `bölge_ortalaması ≥ %25` ve `sapma < +4,0 puan` → Tüm şubelerde ortak sorun vardır; tekil şubeyi suçlamak yerine merkezi standart/ambalaj incelenir (örn. Sıcaklık & Paketleme: 3 şubede `%30,7–%36,4`, ortalama `%34,0`).
   - **Normal Band:** Geri kalan hücreler nötr gösterilir.
2. **Kendi Geçmiş Bazı (Self-Baseline — Aylık Trend):**
   - Şubenin ilgili aydaki olumsuz oranı kendi geçmiş aylık ortalamasıyla kıyaslanır; `+10 puan` üzeri sıçramalar dönemsel anomali olarak işaretlenir.

---

## 2. SemEval-2016 (Micro-F1 & Accuracy) ve 66 Tabakalı Örnek

- **SemEval-2016 Task 5 (Pontiki et al., 2016):** Yön odaklı duygu analizinde (ABSA) dünya çapında standart değerlendirme protokolüdür (Türkçe restoran veri seti İTÜ katkısıyla dahildir). İki ayrı metrik ölçer:
  - **Micro-F1 (Kategori Tespiti):** Yapay zekânın yorumdaki doğru şikâyet kategorilerini ne kadar isabetli bulduğunu (Precision) ve gerçekte var olanların ne kadarını yakalayabildiğini (Recall) birleştiren skor (0–100%).
  - **Accuracy (Duygu Polaritesi):** Doğru tespit edilen kategorilerde duygunun (*olumsuz / olumlu / nötr*) yüzde kaç doğru bilindiği.
- **66 Tabakalı Örnek (Stratified Sample):** 811 yorumun tamamını elle etiketlemek yerine, 3 şube × 3 platform × 3 puan bandı (düşük `1–2★`, orta `2.1–3.9★`, yüksek `4–5★`) kombinasyonlarının her birinden dengeli seçilen 66 yorumluk temsili test setidir (`data/04_validation/gold_labels_todo.json`). Böylece modelin hem pozitif hem negatif hem de farklı şube/platformlardaki gerçek performansı yanlılık olmadan ölçülür.

---

## 3. 7 Operasyonel Kategori Nasıl Belirlendi?

Tek bir makaleden kopyalanmadı; **3 kaynağın senteziyle** QSR operasyonlarına uyarlandı:
1. **Kılıç & Uyanık (2026, Gastroia):** Trendyol Yemek'teki 1.468 şikâyeti 3 üst temada toplar (*Dijital Platform*, *Hizmet/Teslimat*, *Ürün/Lezzet*). Tek başına QSR mutfak içi hataları (eksik ürün vs. soğuk paketleme vs. hijyen) ayrıştırmak için fazla kaba kalır.
2. **Wu et al. (2024, PLOS ONE — OFD-SERV):** 7 çevrim içi yemek teslimat hizmet kalitesi boyutu (*Food Quality, Packaging, Delivery Speed, Courier Attitude, Order Accuracy, Price/Value, Customer Support*).
3. **Pontiki et al. (2016, SemEval-2016):** Restoran yorumları için `Entity#Attribute` şeması.

**Sonuç 7 kategori:**
1. `Siparis_Dogrulugu_Eksik` (eksik ürün/sos/içecek, yanlış ürün, not okunmaması)
2. `Sicaklik_Tazelik_Paketleme` (soğuk/bayat ürün, dökülmüş/dağınık paket)
3. `Urun_Lezzet_Hijyen` (lezzet, pişme, hijyen/yabancı cisim)
4. `Teslimat_Hizi_Kurye` (geç teslimat, kayıp sipariş, kurye tutumu)
5. `Fiyat_Porsiyon_Deger` (küçük porsiyon, fiyat/değer algısı)
6. `Platform_Destek_Iade` (canlı destek, iade reddi, iptal, uygulama durumu)
7. `Belirsiz` (tek kelimelik, somut yön içermeyen yorumlar)

---

## 4. Kural Tabanlı Kök Neden Ayrımı (Kelley Yükleme Kuramı) — Tam Karar Tablosu

Yapay zekâ metinden "kim suçlu" etiketi çıkarmaz; **şube × platform × zaman** verisi üzerinde Kelley'nin 3 kriteri (*Robbins & Judge, 2022, s. 113–114; Schmitt, 2014*) kural tabanlı çalışır:

| Durum / Kural | Uzlaşım (Şubeler) | Ayırt Edicilik (Platform) | Tutarlılık (Son 4 Ay) | Teşhis Sınıfı | Yönlendirilen TAB Gıda Birimi |
|---|---|---|---|---|---|
| **1. İzole / Tekil Sıçrama** | — | — | **Düşük** *(ardışık 2 ayda ≥2 kayıt yok)* | Geçici / İzole Sıçrama | **İzleme Listesi** *(Rastgelelik Hatası önlenir — Robbins & Judge s. 118)* |
| **2. Tek 3P Kanala Özgü** | Düşük | **Yüksek** *(1 platform diğerinin ≥2,2 katı veya ≥%85 pay)* | **Yüksek** | Tekil 3P Kanal (Dışsal) | **Pazarlama (E-Ticaret) / Ticari İlişkiler** *(TAB Gıda s. 22–23, 46)* |
| **3. Bölge Geneli Ürün/Paket** | **Yüksek** *(≥2/3 şubede yüksek, sapma <+4p)* | Düşük *(çoklu platform)* | **Yüksek** | Çoklu Şube Ortak (Merkez / Tedarik) | **Kalite Güvence & Ürün Geliştirme (+ Fasdat Gıda)** *(TAB Gıda s. 60, 79)* |
| **4. Şubeye Özgü / Çok Kanallı** | Düşük veya yüksek sapma (`≥+4p`) | **Düşük** *(tüm kanallarda ortak)* | **Yüksek** | İçsel / Sistemik (Şube İçi) | **Operasyon (Grup Müdürü → Restoran Müdürü)** *(TAB Gıda s. 20–21)* |
| **5. Kritik Hijyen / Ağır Öfke** | *(Yorum bazlı `severity_flag=high`)* | — | — | İtibar Kurtarma Kuyruğu | **Müşteri İlişkileri Merkezi (CRM)** *(TAB Gıda s. 107)* |

---

## 5. 16 Maddelik Aksiyon Kataloğu Nasıl Belirlendi?

İki sıkı filtre uygulandı: **(a)** Sadece **restoran zincirinin kendi yetki alanındaki** aksiyonlar (örn. 3P uygulamanın algoritmasını değiştir gibi yetki dışı öneriler elendi), **(b)** Her maddenin **elimizdeki 9 doğrulanmış kaynaktan birebir sayfa numaralı dayanağı** olması:
- **ACT-01, ACT-04, ACT-08, ACT-09, ACT-11, ACT-13, ACT-15** → TAB Gıda 2025 Faaliyet Raporu (fiş sadeleştirme s. 47, kapalı kutu/termal çanta s. 47, kök neden bazlı denetim s. 82, TAB Akademim s. 59–60, E-Ticaret s. 22–23/46, Kalite Güvence & Fasdat s. 60/79, CRM s. 107).
- **ACT-02, ACT-06, ACT-07** → Lefebvre, Orlowski & Boman (2024, BFJ): dış poşet kontrol listesi (s. 3042, 3045), güvenlik mührü (s. 3042), mühür üstü zaman damgası (Study 2 deneysel kanıtlı, s. 3044–3045).
- **ACT-03, ACT-05, ACT-10, ACT-12** → Wu et al. (2024, PLOS ONE, s. 15): paketleme sonrası görsel kontrol, yalıtımlı/sıcak-soğuk ayrışık ambalaj, gerçek zamanlı hazırlık süresi takibi, kurye/çanta hijyen denetimi.
- **ACT-14** → Bonfanti et al. (2023, BFJ, s. 174–178): anlık dijital menü stok şeffaflığı ve müşteri ikame onayı.
- **ACT-16** → Robbins & Judge (2022, Exhibit 6-3, s. 118) & Schmitt (2014): Rastgelelik Hatasına karşı erken yaptırım yerine izleme listesi.

---

## 6. Hangi Kaynak Hangi Adımda Kullanılıyor? (Tam Eşleme)

| Kaynak | Projede Kullanıldığı Adım |
|---|---|
| **TAB Gıda 2025 Faaliyet Raporu** | Kurumsal vaka (2.030 restoran, 830 BK, 5 kanal), saha hiyerarşisi (Grup→Restoran Md.), departman yönlendirme (Operasyon, E-Ticaret, Kalite Güvence/Fasdat, CRM), KVKK ve 7 operasyonel aksiyon. |
| **Pontiki et al. (2016, SemEval-2016)** | ABSA aspect+polarity şeması ve doğrulama protokolü (**micro-F1** kategori, **Accuracy** polarite). |
| **Lei, Barzilay & Jaakkola (2016, EMNLP)** | Çıkarımsal XAI `rationale_quote` kuralı: kısa, tutarlı ve tek başına tahmini açıklayan birebir metin parçası. |
| **Kılıç & Uyanık (2026, Gastroia)** | Türkiye yemek siparişi şikâyet bağlamı, duygu yoğunluğu (öfke/adaletsizlik) ve çok platformlu + pozitif/negatif dengeli veri çağrısının karşılanması. |
| **Wu et al. (2024, PLOS ONE)** | 7 kategori tasarımına katkı (OFD-SERV boyutları) + s. 15'teki 4 restoran/paketleme/hazırlık aksiyonu. |
| **Lefebvre, Orlowski & Boman (2024, BFJ)** | 3P hata oranı (%24) ve restoran içi düşük maliyetli önlemler (mühür, zaman damgası deneysel etkisi, dış poşet kontrol listesi). |
| **Bonfanti et al. (2023, BFJ)** | Müşteri beklenti yönetimi ve şeffaf stok/ikame iletişimi stratejisi (ACT-14). |
| **Robbins & Judge (15. Baskı, 2022)** | Kelley Yükleme Kuramı (Exhibit 6-1), Temel Yükleme Hatası, Rastgelelik Hatası (Exhibit 6-3), Sınırlı Rasyonellik, Denetimli YZ (Analist HITL düzeltme). |
| **Schmitt (2014, Wiley)** | Kelley (kovaryans/süreç) ile Weiner (istikrar/sonuç) yükleme köprüsü — geçici vs. kalıcı sorun ayrımının kuramsal temeli. |
