/**
 * Single source of truth for all Severity (Status) and Kelley Root Cause badges.
 * Strictly aligned 1-to-1 with `backend/app/analytics.py` (`KELLEY_META` & `status`).
 */

export type BadgeTone = 'critical' | 'high' | 'warning' | 'stable' | 'brand' | 'neutral'

export interface BadgeDescriptor {
  key: string
  label: string
  shortLabel: string
  tone: BadgeTone
  /** Short plain-Turkish rule explaining when this badge is triggered. */
  rule: string
}

export const SEVERITY_BADGES: Record<string, BadgeDescriptor> = {
  anomaly: {
    key: 'anomaly',
    label: 'Anomali · Müdahale Gerekli',
    shortLabel: 'Anomali',
    tone: 'critical',
    rule: 'Şubenin şikâyet oranı, bölge ortalamasını Anomali Eşiği (+4 puan) kadar aşıyor. Bu şube diğerlerinden belirgin şekilde ayrışıyor.',
  },
  chronic: {
    key: 'chronic',
    label: 'Bölge Kronik',
    shortLabel: 'Kronik',
    tone: 'warning',
    rule: 'Bu şube ortalamaya yakın kalsa da bölge genelinin ortalaması Kronik Eşiğin (%25) üzerinde. Sorun tüm bölgede yaygın.',
  },
  chronic_region: {
    key: 'chronic',
    label: 'Bölge Kronik',
    shortLabel: 'Kronik',
    tone: 'warning',
    rule: 'Bu şube ortalamaya yakın kalsa da bölge genelinin ortalaması Kronik Eşiğin (%25) üzerinde. Sorun tüm bölgede yaygın.',
  },
  normal: {
    key: 'normal',
    label: 'Normal Bant',
    shortLabel: 'Normal',
    tone: 'stable',
    rule: 'Hem şube hem bölge ortalaması eşik değerlerin altında, güvenli performans bandında.',
  },
}

/** Exact 5 Kelley attribution outcomes emitted by `backend/app/analytics.py`. */
export const ROOT_CAUSE_BADGES: Record<string, BadgeDescriptor> = {
  ic_sistemik: {
    key: 'ic_sistemik',
    label: 'Şube İçi Sorun',
    shortLabel: 'Şube İçi',
    tone: 'critical',
    rule: 'Şikâyet bu şubede bölge ortalamasının üstünde, tek bir platformla sınırlı değil ve ardışık aylardır sürüyor. Kök neden şube içi mutfak, hazırlık veya vardiya akışıdır.',
  },
  tekil_3p_kanal: {
    key: 'tekil_3p_kanal',
    label: 'Tek Platform Kaynaklı',
    shortLabel: 'Tek Platform',
    tone: 'high',
    rule: 'Bir yemek platformundaki şikâyet oranı diğer kanalların ortalamasından en az +15 puan daha yüksek. Kök neden ilgili platformun kurye SLA veya menü entegrasyonudur.',
  },
  merkez_tedarik: {
    key: 'merkez_tedarik',
    label: 'Merkezi Ürün / Ambalaj',
    shortLabel: 'Merkezi Ürün',
    tone: 'warning',
    rule: 'Bu şube tek başına ayrışmıyor; ancak aynı ürün veya paketleme şikâyeti bölgedeki şubelerin genelinde kronik (%25+) yüksek. Merkezi reçete veya ambalaj standardı incelenmelidir.',
  },
  bolge_kronik_surec: {
    key: 'bolge_kronik_surec',
    label: 'Bölge Geneli İşleyiş',
    shortLabel: 'Bölge Geneli',
    tone: 'warning',
    rule: 'Bu şube bölge ortalamasına yakın ancak sorun tüm bölgede kronik (%25+) seviyede. Tek şube yerine tüm bölgede ortak kontrol standardı gerekir.',
  },
  gecici_izleme: {
    key: 'gecici_izleme',
    label: 'Rutin İzleme',
    shortLabel: 'Rutin İzleme',
    tone: 'stable',
    rule: 'Kalıcı bir sistemik sapma tespit edilmedi (eşik altı veya henüz ardışık aylarda tekrarlamayan geçici dalgalanma). Rutin takip yeterli.',
  },
}

export function getSeverityDescriptor(status?: string | null): BadgeDescriptor {
  if (!status) return SEVERITY_BADGES.normal
  return SEVERITY_BADGES[status] ?? SEVERITY_BADGES.normal
}

export function getRootCauseDescriptor(code?: string | null): BadgeDescriptor {
  if (!code || code === 'ALL' || code === 'genel') {
    return {
      key: 'genel',
      label: 'Genel Bakış',
      shortLabel: 'Genel',
      tone: 'neutral',
      rule: 'Şubenin 6 operasyonel kategorideki birleşik performans özeti.',
    }
  }
  return (
    ROOT_CAUSE_BADGES[code] ?? {
      key: code,
      label: code,
      shortLabel: code,
      tone: 'neutral',
      rule: 'Kök neden sınıflandırması.',
    }
  )
}
