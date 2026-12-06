export type ScreenId = 'genel' | 'incele' | 'gorevler';

export type PlatformId = 'yemeksepeti' | 'trendyol' | 'migros';

export type CategoryId =
  | 'Siparis_Dogrulugu_Eksik'
  | 'Sicaklik_Tazelik_Paketleme'
  | 'Urun_Lezzet_Hijyen'
  | 'Teslimat_Hizi_Kurye'
  | 'Fiyat_Porsiyon_Deger'
  | 'Platform_Destek_Iade'
  | 'Belirsiz';

export type SentimentId = 'negative' | 'positive' | 'neutral';

export type SeverityId = 'low' | 'medium' | 'high';

export type AnomalyStatus = 'anomaly' | 'chronic_region' | 'normal';

export type KelleyType =
  | 'ic_sistemik'
  | 'tekil_3p_kanal'
  | 'merkez_tedarik'
  | 'gecici_izleme';

export type KanbanStatus = 'todo' | 'in_progress' | 'done';

export interface AspectItem {
  category: CategoryId;
  sentiment: SentimentId;
  sub_issue: string;
  rationale_quote: string;
}

export interface AnalyzedReview {
  review_id: string;
  branch_name: string;
  platform: PlatformId;
  date: string;
  rating: number;
  text: string;
  aspects: AspectItem[];
  mentioned_products: string[];
  severity_flag: SeverityId;
}

export interface BranchPlatformStat {
  count: number;
  avg_rating: number;
  negative_rate_pct: number;
}

export interface BranchSummary {
  branch_name: string;
  short_name: string;
  total_reviews: number;
  avg_rating: number;
  negative_reviews: number;
  negative_rate_pct: number;
  self_baseline_pct: number;
  high_severity_count: number;
  platforms: Record<PlatformId, BranchPlatformStat>;
}

export interface HeatmapCell {
  branch_name: string;
  short_branch: string;
  category: CategoryId;
  category_label: string;
  negative_count: number;
  positive_count: number;
  branch_total: number;
  complaint_rate_pct: number;
  region_mean_pct: number;
  delta_from_region: number;
  anomaly_status: AnomalyStatus;
  top_sub_issues: Array<{ sub_issue: string; count: number }>;
  top_products: Array<{ product: string; count: number }>;
}

export interface MonthlyBranchPoint {
  total: number;
  negative: number;
  complaint_rate_pct: number;
  self_baseline_pct: number;
  delta_from_baseline: number;
  is_anomaly: boolean;
  category_rates: Record<string, number>;
}

export interface MonthlyTrendPoint {
  month: string;
  label: string;
  region_baseline_pct: number;
  overall_total: number;
  overall_negative: number;
  overall_rate_pct: number;
  branches: Record<string, MonthlyBranchPoint>;
}

export interface KelleyCriterion {
  level: 'high' | 'low';
  detail: string;
}

export interface TopAction {
  rank: number;
  action_id: string;
  title: string;
  short_label: string;
  department: string;
  implementation_horizon: string;
  description: string;
  operational_steps: string[];
  source_citation: string;
  evidence_note: string;
  branch_context_note: string;
}

export interface DiagnosisItem {
  diagnosis_id: string;
  branch_name: string;
  short_branch: string;
  category: CategoryId;
  category_label: string;
  negative_count: number;
  complaint_rate_pct: number;
  region_mean_pct: number;
  delta_from_region: number;
  anomaly_status: AnomalyStatus;
  kelley_type: KelleyType;
  kelley_label: string;
  department: string;
  tone: 'critical' | 'warning' | 'info' | 'neutral';
  rationale_summary: string;
  kelley_criteria: {
    consensus: KelleyCriterion;
    distinctiveness: KelleyCriterion;
    consistency: KelleyCriterion;
  };
  platform_breakdown: Record<
    PlatformId,
    { total: number; negative: number; rate_pct: number }
  >;
  top_sub_issues: Array<{ sub_issue: string; count: number }>;
  top_products: Array<{ product: string; count: number }>;
  evidence_review_ids: string[];
  top3_actions: TopAction[];
}

export interface KdsBundle {
  generated_at: string;
  organization: {
    brand: string;
    region_label: string;
    scale_note: string;
  };
  baseline_rules: {
    peer_anomaly_delta_pp: number;
    chronic_region_floor_pct: number;
    self_spike_delta_pp: number;
    time_granularity: string;
  };
  overview: {
    total_reviews: number;
    branch_count: number;
    platform_count: number;
    avg_rating: number;
    negative_reviews: number;
    negative_rate_pct: number;
    positive_reviews: number;
    high_severity_count: number;
    anomaly_cell_count: number;
    date_min: string;
    date_max: string;
  };
  branches: BranchSummary[];
  region_categories: Array<{
    category: CategoryId;
    label: string;
    negative_count: number;
    positive_count: number;
    region_mean_pct: number;
    complaint_rate_pct: number;
  }>;
  heatmap: HeatmapCell[];
  monthly_trends: MonthlyTrendPoint[];
  diagnoses: DiagnosisItem[];
  crm_high_severity_ids: string[];
  reviews: AnalyzedReview[];
}

export interface KanbanCard {
  id: string;
  diagnosis_id: string;
  action_id: string;
  title: string;
  short_label: string;
  branch_name: string;
  short_branch: string;
  category: CategoryId;
  category_label: string;
  kelley_type: KelleyType;
  department: string;
  source_citation: string;
  implementation_horizon: string;
  baseline_complaint_rate: number;
  status: KanbanStatus;
  created_at: string;
}

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  Siparis_Dogrulugu_Eksik: 'Sipariş Doğruluğu & Eksik',
  Sicaklik_Tazelik_Paketleme: 'Sıcaklık, Tazelik & Paket',
  Urun_Lezzet_Hijyen: 'Ürün Lezzeti & Hijyen',
  Teslimat_Hizi_Kurye: 'Teslimat Hızı & Kurye',
  Fiyat_Porsiyon_Deger: 'Fiyat, Porsiyon & Değer',
  Platform_Destek_Iade: 'Platform, Destek & İade',
  Belirsiz: 'Belirsiz / Genel',
};

export const SHORT_CATEGORY_LABELS: Record<CategoryId, string> = {
  Siparis_Dogrulugu_Eksik: 'Sipariş / Eksik',
  Sicaklik_Tazelik_Paketleme: 'Sıcaklık / Paket',
  Urun_Lezzet_Hijyen: 'Lezzet / Hijyen',
  Teslimat_Hizi_Kurye: 'Hız / Kurye',
  Fiyat_Porsiyon_Deger: 'Fiyat / Porsiyon',
  Platform_Destek_Iade: 'Platform / İade',
  Belirsiz: 'Belirsiz',
};

export const PLATFORM_LABELS: Record<PlatformId, string> = {
  yemeksepeti: 'Yemeksepeti',
  trendyol: 'Trendyol Yemek',
  migros: 'Migros Yemek',
};

export const SENTIMENT_LABELS: Record<SentimentId, string> = {
  negative: 'Olumsuz',
  positive: 'Olumlu',
  neutral: 'Nötr',
};

// Plain-Turkish operational labels for a Group Manager
export const PLAIN_KELLEY_LABEL: Record<
  KelleyType,
  { source: string; owner: string }
> = {
  ic_sistemik: {
    source: 'Şube İçi Operasyon Sorunu',
    owner: 'Restoran Müdürü (Şube İçi)',
  },
  tekil_3p_kanal: {
    source: 'Tekil Sipariş Platformu Sorunu',
    owner: 'E-Ticaret Ekibi (Platform Yönetimi)',
  },
  merkez_tedarik: {
    source: 'Bölge Geneli Ortak Sorun',
    owner: 'Merkez Kalite Güvence & Tedarik',
  },
  gecici_izleme: {
    source: 'Geçici / Tekil Dalgalanma',
    owner: 'Şimdilik İzleme (Acil Müdahale Yok)',
  },
};

const SUB_ISSUE_LABELS: Record<string, string> = {
  yanlis_urun_ikame: 'Yanlış ürün / izinsiz değişim',
  yanlis_icecek_degisimi: 'Yanlış içecek gönderimi',
  not_okunmamis: 'Sipariş notu okunmamış',
  eksik_urun: 'Eksik ürün',
  eksik_ana_urun: 'Eksik ana ürün',
  eksik_yan_urun_patates: 'Eksik patates / yan ürün',
  eksik_patates: 'Eksik patates',
  eksik_sos: 'Eksik sos',
  eksik_icecek: 'Eksik içecek',
  stok_yok_sorunu: 'Stokta olmayan ürün',
  eksiksiz_teslimat: 'Eksiksiz teslimat',
  soguk_teslimat: 'Soğuk teslimat',
  sicak_taze_teslimat: 'Sıcak ve taze teslimat',
  bayat_lastik_urun: 'Bayat / yumuşamış ürün',
  dokulmus_daginik_paket: 'Dökülmüş / dağınık paket',
  iyi_paketleme: 'Özenli paketleme',
  gec_teslimat: 'Geç teslimat',
  hizli_teslimat: 'Hızlı teslimat',
  siparis_teslim_edilmedi: 'Sipariş teslim edilmedi',
  kurye_olumlu: 'Kibar / ilgili kurye',
  kurye_olumsuz: 'Kurye iletişim sorunu',
  lezzet_olumlu: 'Lezzet memnuniyeti',
  lezzet_olumsuz: 'Lezzet yetersizliği',
  pisme_malzeme_sorunu: 'Pişme / malzeme kusuru',
  hijyen_sorunu: 'Hijyen / gıda güvenliği',
  porsiyon_kucuk: 'Küçük porsiyon',
  fiyat_deger_olumsuz: 'Fiyat / değer şikâyeti',
  iade_destek_sorunu: 'İade / destek sorunu',
  iptal_durum_sorunu: 'Sipariş iptali / gecikme durumu',
  genel_olumlu: 'Genel memnuniyet',
  genel_olumsuz: 'Genel memnuniyetsizlik',
};

export function formatSubIssue(slug: string): string {
  if (SUB_ISSUE_LABELS[slug]) return SUB_ISSUE_LABELS[slug];
  const cleaned = slug.replaceAll('_', ' ');
  return cleaned.charAt(0).toLocaleUpperCase('tr-TR') + cleaned.slice(1);
}
