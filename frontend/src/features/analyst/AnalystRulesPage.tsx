import React, { useEffect, useState } from 'react'
import { Check, CheckCircle2, Database, Save, Sliders, Tag } from 'lucide-react'
import { apiRequest } from '../../api/client'
import type {
  AnalyticsRules,
  OperationalMetricRecord,
  PaginatedReviewsResponse,
} from '../../types/api'
import { Card } from '../../components/ui/Card'
import { InfoTooltip } from '../../components/ui/InfoTooltip'

const CATEGORIES = [
  { key: 'Siparis_Dogrulugu_Eksik', label: 'Sipariş Doğruluğu & Eksik Ürün' },
  { key: 'Sicaklik_Tazelik_Paketleme', label: 'Sıcaklık, Tazelik & Paketleme' },
  { key: 'Teslimat_Hizi_Kurye', label: 'Teslimat Hızı & Kurye' },
  { key: 'Urun_Lezzet_Hijyen', label: 'Ürün Lezzeti & Hijyen' },
  { key: 'Fiyat_Porsiyon_Deger', label: 'Fiyat, Porsiyon & Değer' },
  { key: 'Platform_Destek_Iade', label: 'Platform, Destek & İade' },
  { key: 'Belirsiz', label: 'Belirsiz / Genel' },
]

export function AnalystRulesPage() {
  const [section, setSection] = useState<'rules' | 'telemetry' | 'absa'>('rules')

  // Rules state
  const [rules, setRules] = useState<AnalyticsRules | null>(null)
  const [savingRules, setSavingRules] = useState(false)
  const [rulesSavedMsg, setRulesSavedMsg] = useState<string | null>(null)

  // Telemetry state
  const [telemetry, setTelemetry] = useState<OperationalMetricRecord[]>([])
  const [branches, setBranches] = useState<{ id: number; short_name: string }[]>([])
  const [branchFilter, setBranchFilter] = useState<string>('all')
  const [editingRowId, setEditingRowId] = useState<number | null>(null)
  const [editDraft, setEditDraft] = useState({
    staff_count: 15,
    daily_orders: 330,
    avg_prep_minutes: 14,
    courier_count: 5,
  })
  const [savingMetric, setSavingMetric] = useState(false)

  // ABSA verification state
  const [reviews, setReviews] = useState<PaginatedReviewsResponse | null>(null)
  const [reviewPage, setReviewPage] = useState(1)
  const [savingAspectId, setSavingAspectId] = useState<number | null>(null)

  useEffect(() => {
    apiRequest<AnalyticsRules>('/api/analyst/rules').then(setRules).catch(() => {})
  }, [])

  useEffect(() => {
    if (section === 'telemetry') {
      const q = branchFilter === 'all' ? '' : `?branch_id=${branchFilter}`
      apiRequest<{ branches: { id: number; short_name: string }[]; items: OperationalMetricRecord[] }>(
        `/api/analyst/operational-metrics${q}`,
      )
        .then((res) => {
          setBranches(res.branches)
          setTelemetry(res.items)
        })
        .catch(() => {})
    }
  }, [section, branchFilter])

  useEffect(() => {
    if (section === 'absa') {
      apiRequest<PaginatedReviewsResponse>(
        `/api/analytics/reviews?sentiment=all&page=${reviewPage}&page_size=10`,
      )
        .then(setReviews)
        .catch(() => {})
    }
  }, [section, reviewPage])

  async function handleSaveRules(e: React.FormEvent) {
    e.preventDefault()
    if (!rules) return
    setSavingRules(true)
    setRulesSavedMsg(null)
    try {
      const updated = await apiRequest<AnalyticsRules>('/api/analyst/rules', {
        method: 'PUT',
        body: JSON.stringify({
          anomaly_delta_pp: Number(rules.anomaly_delta_pp),
          chronic_threshold_pct: Number(rules.chronic_threshold_pct),
          consistency_min_months: Number(rules.consistency_min_months),
          single_channel_gap_pp: Number(rules.single_channel_gap_pp),
          min_reviews_for_trend: Number(rules.min_reviews_for_trend),
        }),
      })
      setRules(updated)
      setRulesSavedMsg('Kurallar veritabanına kaydedildi. Tüm bölge grafikleri ve anomali bayrakları güncellendi.')
    } finally {
      setSavingRules(false)
    }
  }

  async function handleSaveMetric(id: number) {
    setSavingMetric(true)
    try {
      const updated = await apiRequest<OperationalMetricRecord>(
        `/api/analyst/operational-metrics/${id}`,
        {
          method: 'PUT',
          body: JSON.stringify(editDraft),
        },
      )
      setTelemetry((prev) =>
        prev.map((m) =>
          m.id === id
            ? {
                ...m,
                staff_count: updated.staff_count,
                daily_orders: updated.daily_orders,
                orders_per_staff: updated.orders_per_staff,
                avg_prep_minutes: updated.avg_prep_minutes,
                courier_count: updated.courier_count,
                data_source: updated.data_source,
              }
            : m,
        ),
      )
      setEditingRowId(null)
    } finally {
      setSavingMetric(false)
    }
  }

  async function handleUpdateAspect(
    aspectId: number,
    category: string,
    sentiment: string,
    subIssue: string,
  ) {
    setSavingAspectId(aspectId)
    try {
      await apiRequest(`/api/analyst/aspects/${aspectId}`, {
        method: 'PUT',
        body: JSON.stringify({
          category,
          sentiment,
          sub_issue: subIssue,
          verified_by_analyst: true,
        }),
      })
      setReviews((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          items: prev.items.map((rev) => ({
            ...rev,
            aspects: rev.aspects.map((a) =>
              a.id === aspectId
                ? {
                    ...a,
                    category,
                    sentiment,
                    verified_by_analyst: true,
                  }
                : a,
            ),
          })),
        }
      })
    } finally {
      setSavingAspectId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100 dark:text-white">
            Analist Yönetimi
          </h1>
          <InfoTooltip
            align="left"
            text="Anomali eşiklerini, şube operasyon verilerini ve ABSA yorum etiketlerini canlı veritabanından yönetin."
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setSection('rules')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              section === 'rules' ? 'bg-[#0a4c75] text-white dark:bg-sky-500 dark:text-zinc-950' : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Kural & Eşikler
          </button>
          <button
            type="button"
            onClick={() => setSection('telemetry')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              section === 'telemetry'
                ? 'bg-[#0a4c75] text-white dark:bg-sky-500 dark:text-zinc-950'
                : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            Operasyon Verileri
          </button>
          <button
            type="button"
            onClick={() => setSection('absa')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              section === 'absa' ? 'bg-[#0a4c75] text-white dark:bg-sky-500 dark:text-zinc-950' : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            ABSA Doğrulama
          </button>
        </div>
      </div>

      {/* Sub-tab 1: Rules & Thresholds */}
      {section === 'rules' && rules && (
        <Card
          title="Anomali ve Kök Neden Eşik Parametreleri"
          subtitle="Burada yaptığınız değişiklikler veritabanına yazılır ve Sorun Merkezi ile Kök Neden ekranlarını anında yeniden hesaplar."
        >
          <form onSubmit={handleSaveRules} className="space-y-6">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-zinc-800 dark:bg-zinc-950/60 p-4">
                <label className="block text-xs font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                  Bölge Üstü Anomali Eşiği (+puan)
                </label>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                  Bir şubenin şikâyet oranı bölge ortalamasını bu puan kadar aştığında kırmızı anomali bayrağı yanar.
                </p>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="25"
                  value={rules.anomaly_delta_pp}
                  onChange={(e) =>
                    setRules({ ...rules, anomaly_delta_pp: Number(e.target.value) })
                  }
                  className="mt-3 w-full rounded-lg border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-slate-900"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-zinc-800 dark:bg-zinc-950/60 p-4">
                <label className="block text-xs font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                  Bölge Geneli Kronik Eşiği (%)
                </label>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                  Bölge ortalaması bu yüzdenin üzerindeyse sorun tek şubeye değil tüm bölgeye özgü kronik kabul edilir.
                </p>
                <input
                  type="number"
                  step="1"
                  min="5"
                  max="80"
                  value={rules.chronic_threshold_pct}
                  onChange={(e) =>
                    setRules({ ...rules, chronic_threshold_pct: Number(e.target.value) })
                  }
                  className="mt-3 w-full rounded-lg border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-slate-900"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-zinc-800 dark:bg-zinc-950/60 p-4">
                <label className="block text-xs font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                  Tutarlılık Süreklilik Eşiği (Ardışık Ay)
                </label>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                  Kelley tutarlılık kriterinde sorunun sistemik sayılması için en az kaç ardışık ay görülmesi gerektiği.
                </p>
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="6"
                  value={rules.consistency_min_months}
                  onChange={(e) =>
                    setRules({ ...rules, consistency_min_months: Number(e.target.value) })
                  }
                  className="mt-3 w-full rounded-lg border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-slate-900"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-zinc-800 dark:bg-zinc-950/60 p-4">
                <label className="block text-xs font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                  Tekil 3P Kanal Fark Eşiği (+puan)
                </label>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                  Bir platformun diğer platformlar ortalamasından ne kadar yüksek olduğunda tekil kanal (dışsal) teşhisi verileceği.
                </p>
                <input
                  type="number"
                  step="1"
                  min="5"
                  max="45"
                  value={rules.single_channel_gap_pp}
                  onChange={(e) =>
                    setRules({ ...rules, single_channel_gap_pp: Number(e.target.value) })
                  }
                  className="mt-3 w-full rounded-lg border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-slate-900"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-zinc-800 dark:bg-zinc-950/60 p-4">
                <label className="block text-xs font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                  Trend & Regresyon Min. Yorum (n)
                </label>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                  Küçük örneklem gürültüsünü önlemek için bir ay/platform noktasında aranan minimum yorum sayısı.
                </p>
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="30"
                  value={rules.min_reviews_for_trend}
                  onChange={(e) =>
                    setRules({ ...rules, min_reviews_for_trend: Number(e.target.value) })
                  }
                  className="mt-3 w-full rounded-lg border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-slate-900"
                />
              </div>
            </div>

            {rulesSavedMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {rulesSavedMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-zinc-800 pt-4">
              <span className="text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                Son güncelleyen: <strong>{rules.updated_by || 'Sistem'}</strong>
              </span>
              <button
                type="submit"
                disabled={savingRules}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a4c75] hover:bg-[#063554] dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingRules ? 'Kaydediliyor...' : 'Kuralları Kaydet ve Uygula'}
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Sub-tab 2: Operational Telemetry Management */}
      {section === 'telemetry' && (
        <Card
          title="Şube Aylık Operasyon Verileri"
          subtitle="Çalışan sayısı, günlük sipariş, hazırlık süresi ve kurye metriklerini güncelleyin. Çapraz regresyon analizi anlık güncellenir."
          action={
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 px-3 py-1.5 text-xs text-slate-700 dark:text-zinc-300 dark:text-zinc-300"
            >
              <option value="all">Tüm Şubeler</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.short_name}
                </option>
              ))}
            </select>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                  <th className="px-3 py-2.5 font-medium">Şube</th>
                  <th className="px-3 py-2.5 font-medium">Ay</th>
                  <th className="px-3 py-2.5 font-medium">Çalışan</th>
                  <th className="px-3 py-2.5 font-medium">Günlük Sipariş</th>
                  <th className="px-3 py-2.5 font-medium">Sip./Kişi</th>
                  <th className="px-3 py-2.5 font-medium">Hazırlık (dk)</th>
                  <th className="px-3 py-2.5 font-medium">Kurye</th>
                  <th className="px-3 py-2.5 font-medium">Kaynak</th>
                  <th className="px-3 py-2.5 font-medium text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800 tabular-nums">
                {telemetry.map((m) => {
                  const isEditing = editingRowId === m.id
                  return (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/60">
                      <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">{m.branch_name}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-zinc-400 dark:text-zinc-400">{m.month_label}</td>
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editDraft.staff_count}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, staff_count: Number(e.target.value) })
                            }
                            className="w-16 rounded border border-slate-300 px-2 py-1"
                          />
                        ) : (
                          m.staff_count
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editDraft.daily_orders}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, daily_orders: Number(e.target.value) })
                            }
                            className="w-20 rounded border border-slate-300 px-2 py-1"
                          />
                        ) : (
                          m.daily_orders
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-zinc-200 dark:text-zinc-200">
                        {m.orders_per_staff}
                      </td>
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.1"
                            value={editDraft.avg_prep_minutes}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                avg_prep_minutes: Number(e.target.value),
                              })
                            }
                            className="w-16 rounded border border-slate-300 px-2 py-1"
                          />
                        ) : (
                          m.avg_prep_minutes
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editDraft.courier_count}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, courier_count: Number(e.target.value) })
                            }
                            className="w-16 rounded border border-slate-300 px-2 py-1"
                          />
                        ) : (
                          m.courier_count
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                        {m.data_source === 'branch_manager_updated'
                          ? 'Şube Müdürü'
                          : m.data_source === 'analyst_updated'
                            ? 'Analist'
                            : 'Başlangıç Kaydı'}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {isEditing ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              disabled={savingMetric}
                              onClick={() => handleSaveMetric(m.id)}
                              className="rounded-lg bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800"
                            >
                              Kaydet
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRowId(null)}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-slate-600 dark:text-zinc-400 dark:text-zinc-400"
                            >
                              İptal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRowId(m.id)
                              setEditDraft({
                                staff_count: m.staff_count,
                                daily_orders: m.daily_orders,
                                avg_prep_minutes: m.avg_prep_minutes,
                                courier_count: m.courier_count,
                              })
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                          >
                            Düzenle
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Sub-tab 3: ABSA Label Verification */}
      {section === 'absa' && (
        <Card
          title="ABSA Yorum Etiketi Doğrulama (İnsan-Döngüde Kalite Kontrol)"
          subtitle="Yapay zekâ tarafından çıkarılan kategori ve duygu etiketlerini doğrulayın veya düzeltin; düzeltmeler doğrudan veritabanına işlenir."
        >
          <div className="divide-y divide-slate-100 dark:divide-zinc-800">
            {reviews?.items.map((rev) => (
              <div key={rev.id} className="py-4 first:pt-0 last:pb-0">
                <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                  <span className="tabular-nums">
                    <strong className="text-slate-800 dark:text-zinc-200 dark:text-zinc-200">{rev.review_code}</strong> · {rev.branch_name} ·{' '}
                    {rev.platform_label} · {rev.review_date} · {rev.rating}★
                  </span>
                </div>
                <p className="text-sm text-slate-800 dark:text-zinc-200 dark:text-zinc-200">{rev.text}</p>

                <div className="mt-3 space-y-2">
                  {rev.aspects.map((asp) => (
                    <div
                      key={asp.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 dark:border-zinc-800 dark:bg-zinc-950/60 px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={asp.category}
                          onChange={(e) =>
                            handleUpdateAspect(asp.id, e.target.value, asp.sentiment, asp.sub_issue)
                          }
                          className="rounded-lg border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 px-2 py-1 text-xs font-medium text-slate-800 dark:text-zinc-200 dark:text-zinc-200"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                        </select>

                        <select
                          value={asp.sentiment}
                          onChange={(e) =>
                            handleUpdateAspect(asp.id, asp.category, e.target.value, asp.sub_issue)
                          }
                          className="rounded-lg border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 px-2 py-1 text-xs font-medium text-slate-800 dark:text-zinc-200 dark:text-zinc-200"
                        >
                          <option value="negative">Olumsuz</option>
                          <option value="neutral">Nötr</option>
                          <option value="positive">Olumlu</option>
                        </select>

                        {asp.rationale_quote && (
                          <span className="text-slate-500 dark:text-zinc-400 italic">“{asp.rationale_quote}”</span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={savingAspectId === asp.id}
                        onClick={() =>
                          handleUpdateAspect(asp.id, asp.category, asp.sentiment, asp.sub_issue)
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          asp.verified_by_analyst
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-white text-slate-700 dark:text-zinc-300 border border-slate-200 hover:bg-slate-900 hover:text-white'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {asp.verified_by_analyst ? 'Doğrulandı' : 'Doğrula'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {reviews && reviews.total_pages > 1 && (
            <div className="mt-5 flex items-center justify-between border-t border-slate-100 dark:border-zinc-800 pt-4 text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
              <span>
                Sayfa {reviews.page} / {reviews.total_pages} (Toplam {reviews.total} yorum)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={reviews.page <= 1}
                  onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 dark:hover:bg-zinc-800/60 disabled:opacity-40"
                >
                  Önceki
                </button>
                <button
                  type="button"
                  disabled={reviews.page >= reviews.total_pages}
                  onClick={() => setReviewPage((p) => Math.min(reviews.total_pages, p + 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 dark:hover:bg-zinc-800/60 disabled:opacity-40"
                >
                  Sonraki
                </button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
