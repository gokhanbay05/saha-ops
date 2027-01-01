import type { Alignment, Side } from "driver.js";

export type DiagnosisSubTab = "analytics" | "reviews" | "solution";
export type TourMode = "demo" | "fresh";

export interface TourNavigator {
  setActiveTab: (tabId: string) => void;
  openBranchDiagnosis: (branchId: number, category: string, subTab?: DiagnosisSubTab) => void;
  setDiagnosisSubTab: (subTab: DiagnosisSubTab) => void;
  selectOverviewCategory: (category: string) => void;
}

export interface TourStepHelpers {
  navigator: TourNavigator;
  ensureDemoRole: (email: string) => Promise<void>;
}

export interface GuidedTourStep {
  id: string;
  title: string;
  description: string;
  roleTag?: string;
  hint?: string;
  selector?: string;
  side?: Side;
  align?: Alignment;
  nextBtnText?: string;
  /** Optional selector inside the highlighted element whose click advances to the next step. */
  interactiveAdvanceSelector?: string;
  beforeEnter?: (helpers: TourStepHelpers) => Promise<void> | void;
}

const CEBECI_ID = 1;
const ISSUE = "Siparis_Dogrulugu_Eksik";

const roleAction =
  (email: string, run: (nav: TourNavigator) => void) =>
  async ({ ensureDemoRole, navigator }: TourStepHelpers) => {
    await ensureDemoRole(email);
    run(navigator);
  };

/**
 * Comprehensive 22-step piece-by-piece multi-role walkthrough designed for first-time visitors.
 * Highlights focused sections rather than giant whole-page blocks and covers every role & tab.
 */
export function buildDemoTourSteps(brandName: string): GuidedTourStep[] {
  const brand = brandName || "saha";
  const openIssues = roleAction("mudur@qsr.local", (n) => n.setActiveTab("issues"));
  const openDiag = (sub: DiagnosisSubTab) =>
    roleAction("mudur@qsr.local", (n) => n.openBranchDiagnosis(CEBECI_ID, ISSUE, sub));

  return [
    {
      id: "demo-welcome",
      roleTag: "Hoş Geldiniz · 3 Rol",
      title: `${brand} Rehberli Keşif`,
      description:
        "Uygulamayı ilk kez açan biri için tüm akışı 3 farklı rol üzerinden (<strong>Grup Müdürü</strong>, <strong>Şube Müdürü</strong> ve <strong>Sistem Yöneticisi</strong>) parça parça gezeceğiz.",
      hint: "İstediğin an ×, Turu Atla veya ESC ile kapatıp serbestçe inceleyebilirsin.",
      nextBtnText: "Tura Başla",
      beforeEnter: roleAction("mudur@qsr.local", (n) => {
        n.setActiveTab("issues");
        n.selectOverviewCategory(ISSUE);
      }),
    },

    /* ── GRUP MÜDÜRÜ · BÖLGE ÖZETİ ──────────────────────────────────────── */
    {
      id: "demo-categories",
      roleTag: "Grup Müdürü · Bölge Özeti",
      selector: '[data-tour="overview-categories"]', side: "bottom", align: "start",
      title: "Sorun Kategorileri",
      description:
        "Tüm müşteri yorumları 6 ana kategoriye ayrılır. Kırmızı etiketli kategoriler bölgede anomali barındırır; birine tıkladığında sayfadaki tüm harita ve grafikler o soruna odaklanır.",
      beforeEnter: openIssues,
    },
    {
      id: "demo-kpis",
      roleTag: "Grup Müdürü · Bölge Özeti",
      selector: '[data-tour="overview-kpis"]', side: "bottom", align: "center",
      title: "Bölge Özet Göstergeleri",
      description:
        "Seçili sorunun bölge şikâyet oranı, ortalamayı aşan <strong>anomali şube sayısı</strong> ve geçen aya göre iyileşme/kötüleşme yönü burada özetlenir.",
      beforeEnter: openIssues,
    },
    {
      id: "demo-map",
      roleTag: "Grup Müdürü · Bölge Özeti",
      selector: '[data-tour="overview-map"]', side: "right", align: "start",
      title: "Bölge Haritası",
      description:
        "15 şubenin harita üzerindeki risk durumu: <strong>kırmızı</strong> anomali, <strong>turuncu</strong> kronik bölge sorunu, <strong>yeşil</strong> normal bant. Bir şubeye tıklayınca özet kartı açılır.",
      beforeEnter: openIssues,
    },
    {
      id: "demo-bar",
      roleTag: "Grup Müdürü · Bölge Özeti",
      selector: '[data-tour="overview-bar"]', side: "left", align: "start",
      title: "Şube Oran Kıyaslaması",
      description:
        "Şubeler yorum hacminden bağımsız %100 oransal olarak kıyaslanır. Dikey kesikli çizgi bölge ortalamasını gösterir; en sorunlu şubeler en üstte yer alır.",
      beforeEnter: openIssues,
    },
    {
      id: "demo-trend",
      roleTag: "Grup Müdürü · Bölge Özeti",
      selector: '[data-tour="overview-trend"]', side: "top", align: "center",
      title: "Platform Bazlı Aylık Trend",
      description:
        "Sipariş platformlarının son 8 aylık şikâyet eğilimi burada ayrışır. Sorun tüm kanallarda mı yoksa tek bir platformda mı yükseliyor hemen görülür.",
      beforeEnter: openIssues,
    },
    {
      id: "demo-table",
      roleTag: "Grup Müdürü · Bölge Özeti",
      selector: '[data-tour="overview-table"]', side: "top", align: "center",
      title: "Şube Performans Tablosu",
      description:
        "Tüm şubelerin puan, şikâyet oranı, vardiya yükü ve hazırlık süresi özet tablosu. Herhangi bir satıra tıklayarak o şubenin kök neden analizine inilebilir.",
      beforeEnter: openIssues,
    },
    {
      id: "demo-puhu",
      roleTag: "Canlı Asistan · Puhu",
      selector: '[data-tour="sidebar-puhu"]', side: "right", align: "end",
      title: "Puhu · Canlı Veri Asistanı",
      description:
        "Kenar çubuğundaki <strong>Puhu</strong>'ya tıklayarak grafiklerin anlamını, sınıflandırma kurallarını ya da yetkili olduğun şubelerin canlı durumunu sorabilirsin. İstersen altındaki göz ikonuyla gizleyebilirsin.",
      hint: "Şimdi otomatik olarak en yüksek şikâyetli şube olan Cebeci analizine geçiyoruz.",
      beforeEnter: openIssues,
    },

    /* ── GRUP MÜDÜRÜ · ŞUBE ANALİZİ (PARÇA PARÇA) ───────────────────────── */
    {
      id: "demo-branch-hero",
      roleTag: "Grup Müdürü · Şube Analizi",
      selector: '[data-tour="branch-hero"]', side: "bottom", align: "center",
      title: "Şube Özeti & Durum Rozetleri",
      description:
        "<strong>Cebeci</strong> şubesindeyiz. Üstteki rozetler sorunun ciddiyetini (<strong>Anomali</strong>) ve kaynağını (<strong>Şube İçi Sorun</strong>) netleştirir; hemen altında personel yükü ve hazırlık süresi görünür.",
      beforeEnter: openDiag("analytics"),
    },
    {
      id: "demo-branch-kelley",
      roleTag: "Grup Müdürü · Şube Analizi",
      selector: '[data-tour="branch-kelley-cards"]', side: "bottom", align: "center",
      title: "3 Boyutlu Kök Neden Kontrolü",
      description:
        "Sistem her şikâyet için 3 soruyu otomatik yanıtlar: <strong>Diğer şubelerde de var mı?</strong>, <strong>Tek platformda mı hepsinde mi?</strong> ve <strong>Ne zamandır sürüyor?</strong> Böylece yanlış birime uyarı gitmez.",
      beforeEnter: openDiag("analytics"),
    },
    {
      id: "demo-branch-breakdown",
      roleTag: "Grup Müdürü · Şube Analizi",
      selector: '[data-tour="branch-platform-breakdown"]', side: "top", align: "center",
      title: "Platform Seyri, Alt-Sorunlar & Ürünler",
      description:
        "Solda şubenin platform bazlı aylık grafiği, sağda ise en çok tekrar eden <strong>alt-sorunlar</strong> (ör. yanlış ürün ikamesi) ve <strong>ürünler</strong> (patates, kola, sos) listelenir. Çubuklara tıklayınca doğrudan o ürünün yorumlarına geçilir.",
      beforeEnter: openDiag("analytics"),
    },
    {
      id: "demo-branch-cross",
      roleTag: "Grup Müdürü · Şube Analizi",
      selector: '[data-tour="branch-cross-ops"]', side: "top", align: "center",
      title: "Operasyon Verileriyle Çapraz Analiz",
      description:
        "Şikâyet oranlarının vardiya personel yükü, günlük sipariş sayısı ve hazırlık süresiyle ilişkisi diğer şubelerle kıyaslanarak gösterilir.",
      beforeEnter: openDiag("analytics"),
    },
    {
      id: "demo-reviews",
      roleTag: "Grup Müdürü · Müşteri Yorumları",
      selector: '[data-tour="branch-reviews-panel"]', side: "top", align: "center",
      title: "Müşteri Yorumları & Kanıtlar",
      description:
        "<strong>Müşteri Yorumları</strong> sekmesindeyiz. Gerçek yorumlarda şikâyete yol açan ifadeler otomatik vurgulanır; kategori, ürün, alt-sorun ve kanal bazlı filtrelenebilir.",
      beforeEnter: openDiag("reviews"),
    },
    {
      id: "demo-solution-ai",
      roleTag: "Grup Müdürü · AI Çözüm",
      selector: '[data-tour="solution-ai-panel"]', side: "right", align: "start",
      title: "AI Aksiyon Önerisi",
      description:
        "Burada isteğe bağlı bir kısıt (ör. <em>yeni personel bütçemiz yok</em>) yazıp <strong>Analiz Et ve Öneri Üret</strong> butonuna basıldığında yapay zekâ şubeye özel somut adımlar üretir.",
      hint: "Dilersen şu an butona basıp canlı öneri ürettirebilir ya da İleri ile devam edebilirsin.",
      beforeEnter: openDiag("solution"),
    },
    {
      id: "demo-solution-form",
      roleTag: "Grup Müdürü · Tahmini Etki & Plan",
      selector: '[data-tour="solution-impact-form"]', side: "left", align: "start",
      title: "Tahmini Etki & Süreç Başlatma",
      description:
        "AI önerisi üretildikten sonra uygulamak istediğin adımları seçtikçe üstteki <strong>Tahmini Etki</strong> alanı olası düşüşü canlı hesaplar; tek tıkla alttaki forma aktarıp şubeye gönderebilirsin.",
      beforeEnter: openDiag("solution"),
    },
    {
      id: "demo-actions",
      roleTag: "Grup Müdürü · Aksiyonlar",
      selector: '[data-tour="actions-workspace"]', side: "top", align: "center",
      title: "Kapalı Devre Aksiyon Takibi",
      description:
        "Başlatılan aksiyonlar 3 adımda ilerler: <strong>Planla → Şube Uygulaması → Bölge Onayı</strong>. Yeni müşteri yorumları geldikçe tahmini düşüş ile gerçekleşen sonuç canlı etki raporunda kıyaslanır ve model kendini günceller.",
      hint: "Şimdi otomatik olarak Cebeci Şube Müdürü hesabına geçiyoruz.",
      beforeEnter: roleAction("mudur@qsr.local", (n) => n.setActiveTab("processes")),
    },

    /* ── ŞUBE MÜDÜRÜ (2 SEKME) ──────────────────────────────────────────── */
    {
      id: "demo-bm-home",
      roleTag: "Şube Müdürü · Şubem",
      selector: '[data-tour="my-branch-hero"]', side: "bottom", align: "center",
      title: "Şube Müdürü Portalı · Cebeci",
      description:
        "Otomatik <strong>Cebeci Şube Müdürü</strong> oturumuna geçtik. Şube müdürü yalnızca kendi şubesinin durumunu, yorumlarını ve <strong>vardiya çalışan sayısı</strong> güncelleme panelini görür.",
      beforeEnter: roleAction("cebeci@qsr.local", (n) => n.setActiveTab("my-branch")),
    },
    {
      id: "demo-bm-actions",
      roleTag: "Şube Müdürü · Aksiyonlar",
      selector: '[data-tour="actions-workspace"]', side: "top", align: "center",
      title: "Şubeye Atanan Aksiyonlar",
      description:
        "Bölge müdürlüğünün gönderdiği aksiyon planları buraya düşer. Şube müdürü sahada uyguladığı adımları ve varsa operasyonel engelleri not düşerek bölge onayına iletir.",
      hint: "Şimdi Sistem Yöneticisi konsoluna geçiyoruz.",
      beforeEnter: roleAction("cebeci@qsr.local", (n) => n.setActiveTab("processes")),
    },

    /* ── SİSTEM YÖNETİCİSİ (TÜM ANA SEKMELER) ───────────────────────────── */
    {
      id: "demo-sys-rules",
      roleTag: "Sistem Yöneticisi · Kural & Eşikler",
      selector: '[data-tour="sys-rules"]', side: "right", align: "start",
      title: "Kural & Eşikler",
      description:
        "<strong>Sistem Yöneticisi</strong> ekranındayız. Anomali, kronik ve platform ayrışma eşikleri buradan düzenlenir; yapılan her değişiklik tüm analizlere anında yansır.",
      beforeEnter: roleAction("admin@qsr.local", (n) => n.setActiveTab("sys-rules")),
    },
    {
      id: "demo-sys-sources",
      roleTag: "Sistem Yöneticisi · Veri Kaynakları",
      selector: '[data-tour="sys-sources"]', side: "top", align: "center",
      title: "Veri Kaynakları, Canlı Akış & CSV",
      description:
        "Sipariş platformları ve POS/KDS API bağlantıları ile <strong>CSV geçmiş veri aktarımı</strong> buradan yönetilir. Üstteki senaryo simülasyonu çubuğu <strong>yalnızca demo ortamında</strong> canlı veri akışını test edebilmen için görünür; gerçek kurulumda yer almaz.",
      beforeEnter: roleAction("admin@qsr.local", (n) => n.setActiveTab("sys-sources")),
    },
    {
      id: "demo-sys-audit",
      roleTag: "Sistem Yöneticisi · Veri Denetimi",
      selector: '[data-tour="sys-audit"]', side: "top", align: "center",
      title: "Veri Denetimi & Düzeltme",
      description:
        "Şubelerin aylık sipariş, hazırlık süresi ve vardiya kayıtları burada denetlenir; hatalı veya eksik dönem verilerine yönetici düzeltmesi yapılabilir.",
      beforeEnter: roleAction("admin@qsr.local", (n) => n.setActiveTab("sys-data")),
    },
    {
      id: "demo-sys-absa",
      roleTag: "Sistem Yöneticisi · Yorum Etiketi Doğrulama",
      selector: '[data-tour="sys-absa"]', side: "top", align: "center",
      title: "ABSA Etiket Doğrulama",
      description:
        "Yapay zekânın yorumlardan çıkardığı kategori, alt-sorun ve duygu etiketleri buradan doğrulanır veya düzeltilir. Doğrulanan örnekler hem grafikleri anında düzeltir hem de gelecek sınıflandırmaları iyileştirir.",
      beforeEnter: roleAction("admin@qsr.local", (n) => n.setActiveTab("sys-absa")),
    },
    {
      id: "demo-sys-org",
      roleTag: "Sistem Yöneticisi · Organizasyon",
      selector: '[data-tour="sys-org"]', side: "top", align: "center",
      title: "Organizasyon, Şubeler & Ekip",
      description:
        "Yeni bölgeler, harita üzerinden yeni şubeler ve rol bazlı kullanıcı hesapları (Grup Müdürü, Şube Müdürü, Analist) buradan yönetilir.",
      beforeEnter: roleAction("admin@qsr.local", (n) => n.setActiveTab("sys-org")),
    },
    {
      id: "demo-sys-brand",
      roleTag: "Sistem Yöneticisi · Marka & Görünüm",
      selector: '[data-tour="sys-brand"]', side: "top", align: "center",
      title: "Marka & Görünüm",
      description:
        "Marka adı, logo, vurgu rengi, kenar çubuğu arka planı ve demo ortamını sıfırlama seçenekleri burada yer alır.",
      beforeEnter: roleAction("admin@qsr.local", (n) => n.setActiveTab("sys-brand")),
    },
    {
      id: "demo-replay-profile",
      roleTag: "Tur Tamamlandı",
      selector: '[data-tour="sidebar-profile"]', side: "right", align: "end",
      title: "Turu İstediğin Zaman Tekrar Başlat",
      description:
        "Rehberli tur bir daha kendiliğinden açılmaz. İhtiyaç duyduğunda sol alttaki <strong>profil kartına</strong> tıklayıp <strong>Turu Başlat</strong> seçeneğiyle bu rehberi istediğin zaman yeniden gezebilirsin.",
      nextBtnText: "Turu Bitir",
      beforeEnter: roleAction("mudur@qsr.local", (n) => {
        n.setActiveTab("issues");
        n.selectOverviewCategory(ISSUE);
      }),
    },
  ];
}

/** Concise onboarding walkthrough for fresh tenants (`is_demo_mode === false`). */
export function buildFreshTourSteps(brandName: string): GuidedTourStep[] {
  const brand = brandName || "saha";
  return [
    {
      id: "fresh-brand",
      roleTag: "Kurulum Rehberi",
      selector: '[data-tour="sys-brand"]', side: "top", align: "center",
      title: "Çalışma Alanınız Hazır",
      description: `<strong>${brand}</strong> çalışma alanı oluşturuldu. Marka adı, logo, vurgu rengi ve arka planı dilediğin zaman buradan güncelleyebilirsin.`,
      beforeEnter: ({ navigator }) => navigator.setActiveTab("sys-brand"),
    },
    {
      id: "fresh-org",
      roleTag: "Kurulum Rehberi",
      selector: '[data-tour="sys-org"]', side: "top", align: "center",
      title: "Şubelerinizi ve Ekibinizi Ekleyin",
      description:
        "Bölgelerinizi, şubelerinizi ve yönetici hesaplarınızı bu ekrandan kolayca tanımlayabilirsiniz.",
      beforeEnter: ({ navigator }) => navigator.setActiveTab("sys-org"),
    },
    {
      id: "fresh-sources",
      roleTag: "Kurulum Rehberi",
      selector: '[data-tour="sys-sources"]', side: "top", align: "center",
      title: "Veri Kaynakları veya CSV Aktarımı",
      description:
        "Sipariş platformlarının API bağlantılarını girebilir ya da geçmiş yorum ve operasyon verilerinizi <strong>CSV</strong> ile hemen yükleyebilirsiniz.",
      beforeEnter: ({ navigator }) => navigator.setActiveTab("sys-sources"),
    },
    {
      id: "fresh-puhu",
      roleTag: "Canlı Asistan · Puhu",
      selector: '[data-tour="sidebar-puhu"]', side: "right", align: "end",
      title: "Puhu · Canlı Veri Asistanı",
      description:
        "Aklına takılan API formatlarını, sınıflandırma kurallarını veya eklediğin şubelerin güncel durumunu <strong>Puhu</strong>'ya sorabilirsin. Puhu yalnızca kendi çalışma alanının verilerini görür.",
    },
    {
      id: "fresh-done",
      roleTag: "Hazırsınız",
      selector: '[data-tour="sidebar-profile"]', side: "right", align: "end",
      title: "Turu İstediğin Zaman Tekrar Başlat",
      description:
        "Çalışma alanınız tamamen size özel olarak izole edildi. Bu rehberi ileride yeniden görmek isterseniz sol alttaki <strong>profil kartından</strong> dilediğiniz zaman başlatabilirsiniz.",
      nextBtnText: "Başla",
    },
  ];
}
