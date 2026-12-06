import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react'
import { apiRequest } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import type {
  AiRecommendationRecord,
  AiRecommendationResponse,
  BranchDiagnosisResponse,
  PaginatedReviewsResponse,
} from '../../types/api'
import { Card } from '../../components/ui/Card'
import { InfoTooltip } from '../../components/ui/InfoTooltip'
import { BranchCombobox } from '../../components/ui/BranchCombobox'
import { HighlightQuote } from '../../components/ui/HighlightQuote'
import { PlatformTrendChart } from '../../components/charts/PlatformTrendChart'
import { CrossScatterChart } from '../../components/charts/CrossScatterChart'

interface BranchDiagnosisPageProps {
  branchId: number
  category: string
  onChangeBranch: (branchId: number) => void
  onChangeCategory: (category: string) => void
  onBackToIssues: () => void
  onCaseCreated: (caseId: number) => void
}

export function BranchDiagnosisPage({
  branchId,
  category,
  onChangeBranch,
  onChangeCategory,
  onBackToIssues,
  onCaseCreated,
}: BranchDiagnosisPageProps) {
  const { user } = useAuth()
  const effectiveCategory = category === 'ALL' ? 'Siparis_Dogrulugu_Eksik' : category

  const [xMetric, setXMetric] = useState('orders_per_staff')
  const [scatterMode, setScatterMode] = useState<'branches' | 'monthly'>('branches')
  const [data, setData] = useState<BranchDiagnosisResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [reviews, setReviews] = useState<PaginatedReviewsResponse | null>(null)
  const [reviewPage, setReviewPage] = useState(1)
  const [reviewPlatform, setReviewPlatform] = useState('all')
  const [reviewSearch, setReviewSearch] = useState('')

  const [showToolTrace, setShowToolTrace] = useState(false)
  const [aiRecord, setAiRecord] = useState<AiRecommendationRecord | null>(null)
  const [aiModelLabel, setAiModelLabel] = useState('gemini-3.5-flash-lite')
  const [aiConfigured, setAiConfigured] = useState(true)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [managerFocus, setManagerFocus] = useState('')
  const [appliedToForm, setAppliedToForm] = useState(false)
  const [formInfusing, setFormInfusing] = useState(false)
  const [loadingPhaseIdx, setLoadingPhaseIdx] = useState(0)

  const AI_LOADING_PHASES = [
    'Şubenin 6 kategorisi ve 8 aylık telemetrisi okunuyor...',
    '15 şubelik rol model kıyaslaması hesaplanıyor...',
    'Geçmiş aksiyon süreçleri ve saha notları taranıyor...',
    '3.856 yorumluk arşivden gerçek kanıtlar çekiliyor...',
    'Veriye dayalı saha aksiyon planı sentezleniyor...',
  ]

  useEffect(() => {
    if (!aiLoading) {
      setLoadingPhaseIdx(0)
      return
    }
    const timer = window.setInterval(() => {
      setLoadingPhaseIdx((prev) => (prev + 1) % AI_LOADING_PHASES.length)
    }, 2300)
    return () => window.clearInterval(timer)
  }, [aiLoading])

  const [caseTitle, setCaseTitle] = useState('')
  const [casePlan, setCasePlan] = useState('')
  const [caseTarget, setCaseTarget] = useState('')
  const [caseSubmitting, setCaseSubmitting] = useState(false)
  const [caseMessage, setCaseMessage] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    apiRequest<BranchDiagnosisResponse>(
      `/api/analytics/branch-diagnosis?branch_id=${branchId}&category=${encodeURIComponent(effectiveCategory)}&x_metric=${encodeURIComponent(xMetric)}`,
    )
      .then((res) => {
        setData(res)
        setCaseTitle(`${res.branch.short_name} · ${res.selected_category_label}`)
        setCaseTarget(String(Math.max(5, Math.round(res.diagnosis.rate_pct - 10))))
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Şube analizi yüklenemedi.'))
      .finally(() => setLoading(false))
  }, [branchId, effectiveCategory, xMetric])

  useEffect(() => {
    setReviewPage(1)
  }, [branchId, effectiveCategory, reviewPlatform, reviewSearch])

  // Check SQLite cache for any previously generated AI recommendation (0 API cost!)
  useEffect(() => {
    let active = true
    setAiRecord(null)
    setAiError(null)
    setAppliedToForm(false)
    apiRequest<AiRecommendationResponse>(
      `/api/ai/recommendation?branch_id=${branchId}&category=${encodeURIComponent(effectiveCategory)}`,
    )
      .then((res) => {
        if (!active) return
        setAiRecord(res.recommendation_record)
        setManagerFocus(res.recommendation_record?.manager_focus || '')
        setAiConfigured(res.ai_status.configured)
        setAiModelLabel(res.ai_status.primary_model)
      })
      .catch(() => {
        if (!active) return
        setAiRecord(null)
      })
    return () => {
      active = false
    }
  }, [branchId, effectiveCategory])

  async function handleGenerateAi(forceRefresh = false) {
    setAiLoading(true)
    setAiError(null)
    setAppliedToForm(false)
    try {
      const res = await apiRequest<AiRecommendationResponse>('/api/ai/recommendation', {
        method: 'POST',
        body: JSON.stringify({
          branch_id: branchId,
          category: effectiveCategory,
          force_refresh: forceRefresh || Boolean(managerFocus.trim()),
          manager_focus: managerFocus.trim(),
        }),
      })
      setAiRecord(res.recommendation_record)
      setAiConfigured(res.ai_status.configured)
      setAiModelLabel(res.ai_status.primary_model)
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI önerisi üretilemedi.')
    } finally {
      setAiLoading(false)
    }
  }

  function handleApplyAiToForm() {
    if (!aiRecord) return
    const rec = aiRecord.recommendation
    setCaseTitle(rec.suggested_title)
    setCaseTarget(String(rec.suggested_target_rate_pct))
    setAppliedToForm(true)
    setFormInfusing(true)

    // Smooth fluid kinetic text stream into the Action Plan textarea (~400ms)
    const fullText = rec.action_plan_draft || ''
    const totalFrames = 18
    let frame = 0
    setCasePlan('')
    const streamTimer = window.setInterval(() => {
      frame += 1
      const cut = Math.ceil((frame / totalFrames) * fullText.length)
      setCasePlan(fullText.slice(0, cut))
      if (frame >= totalFrames) {
        window.clearInterval(streamTimer)
      }
    }, 22)

    window.setTimeout(() => setFormInfusing(false), 1500)
    window.setTimeout(() => setAppliedToForm(false), 2600)
  }

  useEffect(() => {
    const params = new URLSearchParams({
      branch_id: String(branchId),
      category: effectiveCategory,
      platform: reviewPlatform,
      sentiment: 'negative',
      page: String(reviewPage),
      page_size: '8',
    })
    if (reviewSearch.trim()) {
      params.set('search', reviewSearch.trim())
    }
    apiRequest<PaginatedReviewsResponse>(`/api/analytics/reviews?${params.toString()}`)
      .then((res) => setReviews(res))
      .catch(() => setReviews(null))
  }, [branchId, effectiveCategory, reviewPlatform, reviewSearch, reviewPage])

  async function handleCreateCase(e: React.FormEvent) {
    e.preventDefault()
    if (!data) return
    setCaseSubmitting(true)
    setCaseMessage(null)
    try {
      const created = await apiRequest<{ id: number }>('/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          branch_id: data.branch.id,
          category: data.selected_category,
          title: caseTitle,
          root_cause_type: data.diagnosis.kelley_type,
          root_cause_summary: data.diagnosis.summary,
          action_plan: casePlan,
          target_rate_pct: caseTarget ? Number(caseTarget) : undefined,
        }),
      })
      setCasePlan('')
      onCaseCreated(created.id)
    } catch (err) {
      setCaseMessage(err instanceof Error ? err.message : 'Süreç başlatılamadı.')
    } finally {
      setCaseSubmitting(false)
    }
  }

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-zinc-400">
        Yükleniyor...
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
        {error || 'Veri alınamadı.'}
      </div>
    )
  }

  const { diagnosis, operational_telemetry: tel } = data
  const opsDiffPct =
    tel.region_avg.orders_per_staff > 0
      ? Math.round(
          ((tel.branch.orders_per_staff - tel.region_avg.orders_per_staff) /
            tel.region_avg.orders_per_staff) *
            100,
        )
      : 0

  const toneBorder =
    diagnosis.tone === 'danger'
      ? 'border-red-200 bg-red-50/45 dark:border-red-900/60 dark:bg-red-950/25'
      : diagnosis.tone === 'warning'
        ? 'border-amber-200 bg-amber-50/45 dark:border-amber-900/60 dark:bg-amber-950/20'
        : 'border-slate-200 bg-slate-50/70 dark:border-zinc-800 dark:bg-zinc-950/50'

  return (
    <>
      {/* LEVEL 1 (FULL-BLEED STICKY SUB-BAR): Spans edge-to-edge cleanly under the 60px navbar */}
      <div className="fixed left-0 right-0 top-[60px] z-30 border-b border-slate-200/85 bg-white/92 shadow-2xs backdrop-blur-md dark:border-zinc-800/90 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 px-5 py-2 sm:px-8">
          {/* Category Strip (Primary Filter — fits cleanly on 1 row without scrollbar) */}
          <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={onBackToIssues}
              title="Sorun Merkezine Dön"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Geri
            </button>

            <span className="mx-0.5 h-4 w-px shrink-0 bg-slate-200 dark:bg-zinc-800" />

            {data.branch_categories.map((c) => {
              const active = c.category === data.selected_category
              const isAnom = c.status === 'anomaly'
              return (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => onChangeCategory(c.category)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition tabular-nums ${
                    active
                      ? 'border-[#0a4c75] bg-[#0a4c75] text-white dark:border-sky-400 dark:bg-sky-500 dark:text-zinc-950'
                      : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600'
                  }`}
                >
                  {isAnom && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? 'bg-red-300 dark:bg-red-700' : 'bg-red-600'
                      }`}
                    />
                  )}
                  <span>{c.short}</span>
                  <span className="opacity-75">%{c.rate_pct.toFixed(1)}</span>
                </button>
              )
            })}
          </div>

          {/* Branch Picker (Ranked & colored for the selected category above!) */}
          <div className="shrink-0">
            <BranchCombobox
              options={data.branches_list}
              value={data.branch.id}
              onChange={onChangeBranch}
            />
          </div>
        </div>
      </div>

      {/* Page content offset cleanly below the fixed 48px sub-bar */}
      <div className="space-y-6 pt-12">

      {/* LEVEL 2: Active Branch Identity Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {data.branch.short_name}
            <span className="mx-2 font-normal text-slate-300 dark:text-zinc-700">/</span>
            <span className="text-[#0a4c75] dark:text-sky-400">{data.selected_category_label}</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            {data.branch.branch_type} · {data.branch.address} · {data.branch.total_reviews} yorum ·{' '}
            {data.branch.avg_rating}★
          </p>
        </div>
      </div>

      {/* Section 1: Root Cause Verdict */}
      <Card>
        <div className={`rounded-xl border p-5 ${toneBorder}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400">
                <span>Kök Neden Sonucu</span>
                <InfoTooltip
                  align="left"
                  text={`${diagnosis.academic_label}. ${diagnosis.summary}`}
                />
              </div>
              <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                {diagnosis.label}
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                Sorumlu: <strong className="text-slate-900 dark:text-white">{diagnosis.owner}</strong>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-right tabular-nums dark:border-zinc-800 dark:bg-zinc-900">
              <div className="text-2xl font-semibold text-slate-900 dark:text-white">
                %{diagnosis.rate_pct.toFixed(1)}
              </div>
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                {diagnosis.neg_count} şikâyet ·{' '}
                <strong
                  className={
                    diagnosis.delta_pp >= 4
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-700 dark:text-zinc-200'
                  }
                >
                  {diagnosis.delta_pp >= 0 ? '+' : ''}
                  {diagnosis.delta_pp.toFixed(1)}p
                </strong>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-4 md:grid-cols-3 dark:border-zinc-800">
            {diagnosis.pillars.map((p) => (
              <div
                key={p.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                    <span className="truncate">{p.question}</span>
                    <InfoTooltip text={`${p.academic}: ${p.detail}`} />
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-100">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        p.is_alert ? 'bg-red-600' : 'bg-slate-400 dark:bg-zinc-500'
                      }`}
                    />
                    <span className="truncate">{p.level}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Trend + Channels & Sub-issues */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-3 flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Platform Bazında Seyir
              </h3>
              <InfoTooltip text="Bu şubedeki şikâyet oranının yemek platformlarına göre aylık değişimi. Yanıltıcı %0/%100 sıçramalarını önlemek için aylık 3'ten az yorum bulunan dönemler çizilmez." />
            </div>
            <PlatformTrendChart
              months={data.branch_platform_series.months}
              platforms={data.branch_platform_series.platforms}
              height={235}
            />
            <p className="mt-1 text-[11px] text-slate-400 dark:text-zinc-500">
              Aylık 3’ten az yorum bulunan platform dönemleri yanıltıcı sıçramaları önlemek için gizlenir.
            </p>
          </div>

          <div className="space-y-5 lg:col-span-5">
            <div>
              <h3 className="mb-2.5 text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Kanallar
              </h3>
              <div className="space-y-2.5">
                {diagnosis.platform_breakdown.map((p) => (
                  <div key={p.platform}>
                    <div className="mb-1 flex justify-between text-xs tabular-nums">
                      <span className="font-medium text-slate-700 dark:text-zinc-300">
                        {p.label}
                      </span>
                      <span className="text-slate-500 dark:text-zinc-400">
                        <strong className="text-slate-900 dark:text-zinc-100">
                          %{p.rate_pct.toFixed(1)}
                        </strong>{' '}
                        ({p.neg_count}/{p.total})
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-[#0a4c75] dark:bg-sky-400"
                        style={{ width: `${Math.min(100, p.rate_pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 dark:border-zinc-800">
              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Alt-Sorunlar
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-600 tabular-nums dark:text-zinc-400">
                  {data.top_sub_issues.slice(0, 4).map((s) => (
                    <li key={s.sub_issue} className="flex justify-between gap-2">
                      <span className="truncate">{s.label}</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {s.count}
                      </span>
                    </li>
                  ))}
                  {data.top_sub_issues.length === 0 && <li className="text-slate-400">—</li>}
                </ul>
              </div>
              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Ürünler
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-600 tabular-nums dark:text-zinc-400">
                  {data.top_products.slice(0, 4).map((p) => (
                    <li key={p.product} className="flex justify-between gap-2">
                      <span className="truncate">{p.product}</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {p.count}
                      </span>
                    </li>
                  ))}
                  {data.top_products.length === 0 && <li className="text-slate-400">—</li>}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Section 2: Operational Telemetry & Cross-Analysis */}
      <Card
        title="Operasyon Verileriyle Çapraz Analiz"
        tooltip="Bu şubenin şikâyet oranını diğer bölge şubelerinin personel yükü, hazırlık süresi veya kurye kapasitesiyle kıyaslar. Sağ-üst köşe hem yoğunluğun hem şikâyetin yüksek olduğu şubeleri gösterir."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => setScatterMode('branches')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  scatterMode === 'branches'
                    ? 'bg-white text-[#0a4c75] shadow-2xs dark:bg-zinc-800 dark:text-sky-400'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Şube Özeti ({data.cross_analysis.branch_points?.length ?? 15})
              </button>
              <button
                type="button"
                onClick={() => setScatterMode('monthly')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  scatterMode === 'monthly'
                    ? 'bg-white text-[#0a4c75] shadow-2xs dark:bg-zinc-800 dark:text-sky-400'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Aylık ({data.cross_analysis.points.length})
              </button>
            </div>
            <select
              value={xMetric}
              onChange={(e) => setXMetric(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#0a4c75] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              {data.cross_analysis.available_metrics.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        }
      >
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 tabular-nums dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-zinc-400">
              <Users className="h-3.5 w-3.5" /> Personel Yükü
              <InfoTooltip text="Günlük sipariş sayısının ortalama vardiya çalışan sayısına oranı." />
            </div>
            <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
              {tel.branch.orders_per_staff}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-zinc-400">
                sip./kişi
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
              Bölge {tel.region_avg.orders_per_staff} (
              <strong
                className={
                  opsDiffPct > 10
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-700 dark:text-zinc-200'
                }
              >
                {opsDiffPct >= 0 ? '+' : ''}
                {opsDiffPct}%
              </strong>
              )
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 tabular-nums dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-xs text-slate-500 dark:text-zinc-400">Vardiya Kadrosu</div>
            <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
              {tel.branch.staff_count}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-zinc-400">kişi</span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
              Bölge ort. {tel.region_avg.staff_count} · {tel.branch.courier_count} kurye
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 tabular-nums dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="text-xs text-slate-500 dark:text-zinc-400">Günlük Sipariş</div>
            <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
              {tel.branch.daily_orders}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
              Bölge ort. {tel.region_avg.daily_orders} fiş/gün
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 tabular-nums dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-zinc-400">
              <Clock className="h-3.5 w-3.5" /> Hazırlık Süresi
            </div>
            <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
              {tel.branch.avg_prep_minutes}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-zinc-400">dk</span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
              Bölge ort. {tel.region_avg.avg_prep_minutes} dk
            </div>
          </div>
        </div>

        <CrossScatterChart
          cross={data.cross_analysis}
          mode={scatterMode}
          selectedBranchName={data.branch.short_name}
          categoryLabel={data.selected_category_label}
          height={310}
        />

        <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-700 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300">
          <strong className="text-slate-900 dark:text-white">Özet Yorum: </strong>
          {data.cross_analysis.manager_takeaway || data.cross_analysis.regression.interpretation}
        </div>
      </Card>

      {/* Section 3: Live Agentic SQL-RAG Gemini Advisor + Start Action Case */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card
          className="lg:col-span-6"
          title="AI Aksiyon Önerisi (SQL-RAG)"
          tooltip="Model sabit özet yerine 5 salt okunur veritabanı aracıyla (6 kategori profili, 15 şube rol model kıyaslaması, 3.856 yorum araması, geçmiş saha notları ve regresyon) kendi otonom araştırmasını yaparak öneri üretir."
          action={
            <div className="flex items-center gap-1.5">
              {aiRecord && (
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleGenerateAi(true)}
                  title="Mevcut odakla veritabanını yeniden araştır"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <RefreshCw className={`h-3 w-3 ${aiLoading ? 'animate-spin' : ''}`} />
                  Yenile
                </button>
              )}
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                {aiRecord ? aiRecord.model_used : aiModelLabel}
              </span>
            </div>
          }
        >
          {/* Optional Manager Focus / Constraint Input (Dark-mode focus bg fixed!) */}
          <div className="mb-3.5 flex items-center gap-2">
            <input
              type="text"
              value={managerFocus}
              onChange={(e) => setManagerFocus(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !aiLoading && aiConfigured) {
                  e.preventDefault()
                  handleGenerateAi(true)
                }
              }}
              placeholder="İsteğe bağlı odak veya kısıt yazın (ör. yeni personel bütçemiz yok, sadece Trendyol)..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#0a4c75] focus:bg-white dark:border-zinc-700 dark:bg-zinc-950/80 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-sky-400 dark:focus:bg-zinc-900"
            />
            {aiRecord && managerFocus.trim() !== (aiRecord.manager_focus || '') && (
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => handleGenerateAi(true)}
                className="ai-gradient-btn shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
              >
                Uygula
              </button>
            )}
          </div>

          {aiLoading ? (
            <div className="ai-prism-frame">
              <div className="relative z-10 overflow-hidden rounded-[14.5px] bg-white/92 px-5 py-9 text-center backdrop-blur-xl dark:bg-zinc-950/92">
                {/* Warped Liquid Aurora Blobs */}
                <div
                  aria-hidden="true"
                  className="ai-blob-a pointer-events-none absolute -left-8 -top-10 h-40 w-40 bg-gradient-to-tr from-sky-400/30 via-indigo-500/28 to-fuchsia-500/28 blur-3xl dark:from-sky-400/25 dark:via-indigo-500/30 dark:to-pink-500/25"
                />
                <div
                  aria-hidden="true"
                  className="ai-blob-b pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 bg-gradient-to-tl from-cyan-400/28 via-violet-500/26 to-rose-400/24 blur-3xl dark:from-cyan-400/22 dark:via-purple-500/28 dark:to-rose-500/22"
                />

                <div className="relative z-10 flex flex-col items-center gap-3">
                  {/* Morphing Fluid AI Orb */}
                  <div className="relative flex h-12 w-12 items-center justify-center">
                    <div className="ai-orb absolute inset-0 opacity-90" />
                    <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white/85 backdrop-blur-md dark:bg-zinc-950/80">
                      <Sparkles className="h-4 w-4 animate-pulse text-indigo-600 dark:text-sky-300" />
                    </div>
                  </div>

                  <div>
                    <div className="bg-gradient-to-r from-[#0a4c75] via-indigo-600 to-fuchsia-600 bg-clip-text text-xs font-semibold text-transparent dark:from-sky-300 dark:via-indigo-300 dark:to-fuchsia-300">
                      {data.branch.short_name} · Agentic SQL-RAG Çalışıyor
                    </div>
                    <div className="mt-1 text-[11.5px] font-medium text-slate-600 transition-opacity duration-300 dark:text-zinc-300">
                      {AI_LOADING_PHASES[loadingPhaseIdx]}
                    </div>
                  </div>

                  {/* Iridescent Flowing Skeleton Lines */}
                  <div className="mt-2 w-full max-w-sm space-y-2">
                    <div className="ai-skeleton-bar h-2 w-full rounded-full" />
                    <div className="ai-skeleton-bar mx-auto h-2 w-4/5 rounded-full" />
                    <div className="ai-skeleton-bar mx-auto h-2 w-3/5 rounded-full" />
                  </div>
                </div>
              </div>
            </div>
          ) : aiRecord ? (
            <div className="animate-modal-pop space-y-3.5">
              {/* Executive Summary + Priority + Target */}
              <div className="rounded-xl border border-slate-200/85 bg-slate-50/80 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${
                        aiRecord.recommendation.priority_level === 'kritik'
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/80 dark:text-red-300'
                          : aiRecord.recommendation.priority_level === 'yuksek'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                            : aiRecord.recommendation.priority_level === 'orta'
                              ? 'bg-sky-100 text-[#0a4c75] dark:bg-sky-950/80 dark:text-sky-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      Öncelik: {aiRecord.recommendation.priority_level}
                    </span>
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                      {aiRecord.tool_trace?.length || 0} DB sorgusu · {aiRecord.evidence_count} yorum
                      {aiRecord.cached ? ' · önbellek' : ' · canlı'}
                    </span>
                  </div>
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                    30 Gün Hedef: %{aiRecord.recommendation.suggested_target_rate_pct.toFixed(1)}
                  </span>
                </div>

                {aiRecord.manager_focus && (
                  <div className="mb-2 rounded-lg border border-sky-200/70 bg-sky-50/70 px-2.5 py-1.5 text-[11px] text-[#0a4c75] dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300">
                    <strong>Yönetici Odağı:</strong> {aiRecord.manager_focus}
                  </div>
                )}

                <p className="text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                  {aiRecord.recommendation.executive_summary}
                </p>

                {aiRecord.recommendation.benchmark_insight && (
                  <div className="mt-2.5 border-t border-slate-200/75 pt-2 text-[11.5px] leading-relaxed text-slate-600 dark:border-zinc-800 dark:text-zinc-400">
                    <strong className="text-slate-800 dark:text-zinc-200">
                      Rol Model Kıyaslaması:{' '}
                    </strong>
                    {aiRecord.recommendation.benchmark_insight}
                  </div>
                )}
              </div>

              {/* Action Steps */}
              <div className="space-y-2">
                {aiRecord.recommendation.action_steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0a4c75]/10 text-[11px] font-bold text-[#0a4c75] dark:bg-sky-400/15 dark:text-sky-400">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {step.step_title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10.5px]">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {step.owner}
                        </span>
                        <span className="text-slate-400 dark:text-zinc-500">{step.timeframe}</span>
                      </div>
                    </div>
                    <p className="mt-1.5 pl-7 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                      {step.detail}
                    </p>
                  </div>
                ))}
              </div>

              {/* XAI Evidence Highlights */}
              {aiRecord.recommendation.evidence_highlights.length > 0 && (
                <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 px-3.5 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-950/40">
                  <div className="mb-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                    Dayanak Bulgular
                  </div>
                  <ul className="list-disc space-y-0.5 pl-4 text-[11.5px] text-slate-600 dark:text-zinc-400">
                    {aiRecord.recommendation.evidence_highlights.map((ev, i) => (
                      <li key={i}>{ev}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Bottom Bar: Research Trace Toggle + One-click Transfer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowToolTrace((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-slate-500 transition hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <Database className="h-3.5 w-3.5" />
                  {showToolTrace
                    ? 'Araştırma izini gizle'
                    : `AI Araştırma İzi (${aiRecord.tool_trace?.length || 0} araç çağrısı)`}
                </button>

                {user?.role === 'group_manager' && (
                  <button
                    type="button"
                    onClick={handleApplyAiToForm}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition ${
                      appliedToForm
                        ? 'bg-emerald-600 dark:bg-emerald-500 dark:text-zinc-950'
                        : 'ai-gradient-btn'
                    }`}
                  >
                    {appliedToForm ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Forma Aktarıldı
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Aksiyon Formuna Aktar
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* XAI Tool-Calling Research Trace */}
              {showToolTrace && (
                <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-[11px] dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="font-semibold text-slate-700 dark:text-zinc-300">
                    Modelin Otonom Çağırdığı Veritabanı Araçları
                  </div>
                  {aiRecord.tool_trace && aiRecord.tool_trace.length > 0 ? (
                    aiRecord.tool_trace.map((tr, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 dark:border-zinc-800/80 dark:bg-zinc-900/70"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-semibold text-[#0a4c75] dark:text-sky-400">
                            {i + 1}. {tr.label}
                          </span>
                          <code className="text-[10px] text-slate-400 dark:text-zinc-500">
                            {tr.tool}({Object.entries(tr.args || {})
                              .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
                              .join(', ')})
                          </code>
                        </div>
                        <div className="mt-0.5 text-slate-600 dark:text-zinc-400">{tr.summary}</div>
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-500 dark:text-zinc-400">
                      Önbellekteki eski kayıt araç izi içermiyor — güncel SQL-RAG analizi için{' '}
                      <strong>Yenile</strong> butonuna tıklayın.
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200/85 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-200">
                <Sparkles className="h-4 w-4 text-[#0a4c75] dark:text-sky-400" />
                Otonom Veritabanı Araştırmalı Saha Önerisi
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                Model, <strong>{data.branch.short_name}</strong> şubesini 6 kategorideki profili,
                8 aylık personel/sipariş geçmişi, 15 şubelik rol model kıyaslaması, geçmiş saha
                notları ve 3.856 yorumluk arşiv üzerinden araç çağrılarıyla inceleyerek somut
                aksiyon adımları çıkarır.
              </p>

              {aiError && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {aiError}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!aiConfigured}
                  onClick={() => handleGenerateAi(false)}
                  className="ai-gradient-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Veritabanını Araştır & Öneri Üret
                </button>
              </div>
            </div>
          )}
        </Card>

        <div className={`relative lg:col-span-6 ${formInfusing ? 'ai-transfer-card' : ''}`}>
          {formInfusing && <div aria-hidden="true" className="ai-transfer-sweep" />}
          <Card
            className="h-full"
            title="Aksiyon Süreci Başlat"
            tooltip="Başlatılan süreç 4 adımlı onay ve şube geri bildirim akışına (Süreç Takibi) düşer."
            action={
              formInfusing ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-sky-500/15 via-indigo-500/15 to-fuchsia-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-sky-300">
                  <Sparkles className="h-3 w-3 animate-pulse" />
                  AI Aktarıyor
                </span>
              ) : undefined
            }
          >
            {user?.role === 'group_manager' ? (
              <form onSubmit={handleCreateCase} className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                      Başlık
                    </label>
                    <input
                      type="text"
                      required
                      value={caseTitle}
                      onChange={(e) => setCaseTitle(e.target.value)}
                      className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition-all duration-300 focus:border-[#0a4c75] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-sky-400 ${
                        formInfusing ? 'ai-field-glow' : ''
                      }`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                      Hedef (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      value={caseTarget}
                      onChange={(e) => setCaseTarget(e.target.value)}
                      className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 tabular-nums outline-none transition-all duration-300 focus:border-[#0a4c75] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-sky-400 ${
                        formInfusing ? 'ai-field-glow' : ''
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                    Aksiyon Planı
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={casePlan}
                    onChange={(e) => setCasePlan(e.target.value)}
                    placeholder="Şubede uygulanacak somut adımları yazın..."
                    className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition-all duration-300 focus:border-[#0a4c75] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-sky-400 ${
                      formInfusing ? 'ai-field-glow' : ''
                    }`}
                  />
                </div>

              {caseMessage && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {caseMessage}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={caseSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a4c75] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#063554] disabled:opacity-60 dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  {caseSubmitting ? 'Başlatılıyor...' : 'Süreci Başlat'}
                </button>
              </div>
            </form>
          ) : (
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                Süreç başlatma yetkisi yalnızca Grup Müdürü rolündedir.
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Section 4: Paginated XAI Evidence Reviews */}
      <Card
        title={`Yorum Kanıtları (${reviews?.total ?? 0})`}
        tooltip="Vurgulanan kısımlar modelin bu kategoriyi seçerken dayandığı birebir müşteri ifadeleridir."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
              <input
                type="text"
                value={reviewSearch}
                onChange={(e) => setReviewSearch(e.target.value)}
                placeholder="Yorum ara..."
                className="w-40 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-[#0a4c75] focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-sky-400 dark:focus:bg-zinc-900"
              />
            </div>
            <select
              value={reviewPlatform}
              onChange={(e) => setReviewPlatform(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <option value="all">Tüm Kanallar</option>
              <option value="yemeksepeti">Yemeksepeti</option>
              <option value="trendyol">Trendyol</option>
              <option value="migros">Migros</option>
            </select>
          </div>
        }
      >
        <div className="divide-y divide-slate-100 dark:divide-zinc-800">
          {reviews?.items.map((rev) => {
            const matchingQuotes = rev.aspects
              .filter((a) => a.category === effectiveCategory && a.sentiment === 'negative')
              .map((a) => a.rationale_quote)
            return (
              <div key={rev.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums dark:text-zinc-400">
                  <span>
                    <strong className="text-slate-700 dark:text-zinc-200">{rev.review_code}</strong>{' '}
                    · {rev.platform_label} · {rev.review_date} ·{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {rev.rating.toFixed(1)}★
                    </strong>
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {rev.aspects
                      .filter((a) => a.sentiment === 'negative')
                      .map((a) => (
                        <span
                          key={a.id}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-zinc-800 dark:text-zinc-300"
                        >
                          {a.sub_issue ? a.sub_issue.replace(/_/g, ' ') : a.category_label}
                        </span>
                      ))}
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-zinc-200">
                  <HighlightQuote text={rev.text} quotes={matchingQuotes} />
                </p>
              </div>
            )
          })}

          {reviews && reviews.items.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400 dark:text-zinc-500">
              Yorum bulunamadı.
            </div>
          )}
        </div>

        {reviews && reviews.total_pages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 tabular-nums dark:border-zinc-800 dark:text-zinc-400">
            <span>
              Sayfa {reviews.page} / {reviews.total_pages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={reviews.page <= 1}
                onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Önceki
              </button>
              <button
                type="button"
                disabled={reviews.page >= reviews.total_pages}
                onClick={() => setReviewPage((p) => Math.min(reviews.total_pages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Sonraki <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </Card>
      </div>
    </>
  )
}
