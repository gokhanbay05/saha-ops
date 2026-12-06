import { useEffect, useMemo, useRef, useState } from 'react'
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { ArrowRight, ArrowUpDown, Search, TrendingDown, TrendingUp } from 'lucide-react'
import { apiRequest } from '../../api/client'
import type { IssuesOverviewResponse, TableBranchRow } from '../../types/api'
import { Card } from '../../components/ui/Card'
import { InfoTooltip } from '../../components/ui/InfoTooltip'
import { BranchMap } from '../../components/charts/BranchMap'
import { Stacked100BarChart } from '../../components/charts/Stacked100BarChart'
import { PlatformTrendChart } from '../../components/charts/PlatformTrendChart'
import { Sparkline } from '../../components/charts/Sparkline'

interface IssuesOverviewPageProps {
  selectedCategory: string
  onChangeCategory: (category: string) => void
  onOpenBranchDiagnosis: (branchId: number, category: string) => void
  onOpenProcesses?: () => void
  readOnly?: boolean
}

const PLATFORMS = [
  { key: 'all', label: 'Tüm Kanallar' },
  { key: 'yemeksepeti', label: 'Yemeksepeti' },
  { key: 'trendyol', label: 'Trendyol' },
  { key: 'migros', label: 'Migros' },
]

export function IssuesOverviewPage({
  selectedCategory,
  onChangeCategory,
  onOpenBranchDiagnosis,
  onOpenProcesses,
  readOnly = false,
}: IssuesOverviewPageProps) {
  const [platform, setPlatform] = useState('all')
  const [data, setData] = useState<IssuesOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [focusedBranchId, setFocusedBranchId] = useState<number | null>(null)
  const [tableView, setTableView] = useState<'focused' | 'matrix'>('focused')
  const [statusFilter, setStatusFilter] = useState<'all' | 'anomaly' | 'chronic_region' | 'normal'>('all')
  const [sorting, setSorting] = useState<SortingState>([{ id: 'issue_rate_pct', desc: true }])
  const [globalFilter, setGlobalFilter] = useState('')
  const [showFloatingBar, setShowFloatingBar] = useState(false)
  const heroCardRef = useRef<HTMLDivElement | null>(null)

  // Zero-layout-shift IntersectionObserver: hero card stays in normal flow,
  // separate fixed full-bleed slim bar glides in on GPU once hero scrolls under navbar.
  useEffect(() => {
    const el = heroCardRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowFloatingBar(!entry.isIntersecting && entry.boundingClientRect.bottom <= 68)
      },
      {
        rootMargin: '-64px 0px 0px 0px',
        threshold: 0,
      },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [Boolean(data)])

  useEffect(() => {
    setLoading(true)
    setError(null)
    apiRequest<IssuesOverviewResponse>(
      `/api/analytics/issues-overview?category=${encodeURIComponent(selectedCategory)}&platform=${encodeURIComponent(platform)}`,
    )
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Veri yüklenemedi.'))
      .finally(() => setLoading(false))
  }, [selectedCategory, platform])

  const filteredTableRows = useMemo(() => {
    const rows = data?.table_rows ?? []
    if (statusFilter === 'all') return rows
    return rows.filter((r) => r.status === statusFilter)
  }, [data, statusFilter])

  const columns = useMemo<ColumnDef<TableBranchRow>[]>(() => {
    if (tableView === 'matrix' && data) {
      const catCols: ColumnDef<TableBranchRow>[] = data.categories_summary.map((cat) => ({
        id: cat.category,
        header: cat.short,
        accessorFn: (row) => row.categories[cat.category]?.rate_pct ?? 0,
        cell: ({ row }) => {
          const cell = row.original.categories[cat.category]
          if (!cell) return '—'
          const isAnom = cell.status === 'anomaly'
          const isChron = cell.status === 'chronic_region'
          return (
            <button
              type="button"
              onClick={() => onOpenBranchDiagnosis(row.original.branch_id, cat.category)}
              className="group text-left tabular-nums"
            >
              <div className="flex items-center gap-1.5">
                {isAnom && <span className="h-2 w-2 rounded-full bg-red-600" />}
                {isChron && <span className="h-2 w-2 rounded-full bg-amber-500" />}
                <span
                  className={`text-sm ${
                    isAnom
                      ? 'font-semibold text-red-600 dark:text-red-400'
                      : 'font-medium text-slate-800 dark:text-zinc-200'
                  } group-hover:underline`}
                >
                  %{cell.rate_pct.toFixed(1)}
                </span>
              </div>
              {isAnom && (
                <div className="text-[11px] font-medium text-red-600 dark:text-red-400">
                  +{cell.delta_pp.toFixed(1)}p
                </div>
              )}
            </button>
          )
        },
      }))

      return [
        {
          accessorKey: 'short_name',
          header: 'Şube',
          cell: ({ row }) => (
            <div>
              <div className="font-semibold text-slate-900 dark:text-zinc-100">
                {row.original.short_name}
              </div>
              <div className="text-xs text-slate-500 tabular-nums dark:text-zinc-400">
                {row.original.total_reviews} yorum · {row.original.avg_rating}★
              </div>
            </div>
          ),
        },
        ...catCols,
      ]
    }

    return [
      {
        accessorKey: 'short_name',
        header: 'Şube',
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-slate-900 dark:text-zinc-100">
              {row.original.short_name}
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">
              {row.original.branch_type}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'issue_rate_pct',
        header: 'Şikâyet Oranı',
        cell: ({ row }) => {
          const r = row.original
          const isAnom = r.status === 'anomaly'
          const isChron = r.status === 'chronic_region'
          return (
            <div className="flex items-center gap-1.5 tabular-nums">
              <span
                className={`h-2 w-2 rounded-full ${
                  isAnom ? 'bg-red-600' : isChron ? 'bg-amber-500' : 'bg-[#0a4c75] dark:bg-sky-400'
                }`}
              />
              <span
                className={`text-sm font-semibold ${
                  isAnom
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-zinc-100'
                }`}
              >
                %{r.issue_rate_pct.toFixed(1)}
              </span>
              <span className="text-xs text-slate-400 dark:text-zinc-500">
                ({r.issue_neg_count}/{r.total_reviews})
              </span>
            </div>
          )
        },
      },
      {
        accessorKey: 'delta_pp',
        header: () => (
          <span className="inline-flex items-center gap-1">
            Bölge Farkı
            <InfoTooltip text="Şubenin bu sorundaki oranının bölge ortalamasından kaç puan yüksek veya düşük olduğu." />
          </span>
        ),
        cell: ({ row }) => {
          const d = row.original.delta_pp
          const isAnom = row.original.status === 'anomaly'
          return (
            <span
              className={`text-sm font-medium tabular-nums ${
                isAnom
                  ? 'font-semibold text-red-600 dark:text-red-400'
                  : d > 0
                    ? 'text-slate-700 dark:text-zinc-300'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {d >= 0 ? '+' : ''}
              {d.toFixed(1)}p
            </span>
          )
        },
      },
      {
        id: 'sparkline',
        header: 'Son 6 Ay',
        enableSorting: false,
        cell: ({ row }) => (
          <Sparkline
            values={row.original.sparkline.map((s) => s.rate_pct)}
            isAlert={row.original.status === 'anomaly'}
          />
        ),
      },
      {
        accessorKey: 'orders_per_staff',
        header: () => (
          <span className="inline-flex items-center gap-1">
            Personel Yükü
            <InfoTooltip text="Günlük toplam sipariş sayısının ortalama vardiya çalışan sayısına bölümü (sipariş / kişi)." />
          </span>
        ),
        cell: ({ row }) => (
          <div className="text-xs text-slate-700 tabular-nums dark:text-zinc-300">
            <span className="font-semibold text-slate-900 dark:text-zinc-100">
              {row.original.orders_per_staff}
            </span>{' '}
            sip./kişi
            <div className="text-[11px] text-slate-400 dark:text-zinc-500">
              {row.original.staff_count} çalışan · {row.original.avg_prep_minutes} dk
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'kelley_label',
        header: 'Kök Neden',
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
            {row.original.kelley_label}
          </span>
        ),
      },
      {
        id: 'action',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() =>
              onOpenBranchDiagnosis(
                row.original.branch_id,
                selectedCategory === 'ALL' ? 'Siparis_Dogrulugu_Eksik' : selectedCategory,
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-[#0a4c75] hover:bg-[#0a4c75] hover:text-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-sky-400 dark:hover:bg-sky-500 dark:hover:text-zinc-950"
          >
            İncele
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ),
      },
    ]
  }, [tableView, data, onOpenBranchDiagnosis, selectedCategory])

  const table = useReactTable({
    data: filteredTableRows,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  })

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

  const activeCategoryForDrill =
    selectedCategory === 'ALL' ? 'Siparis_Dogrulugu_Eksik' : selectedCategory

  const peakBranchObj = data.map_branches.find((b) => b.short_name === data.kpis.peak_branch_name)
  const anomalyList = data.kpis.anomaly_branches ?? []

  return (
    <>
      {/* FLOATING FULL-BLEED SLIM ISSUE BAR (GPU transform/opacity only -> ZERO scroll lag/shift) */}
      <div
        aria-hidden={!showFloatingBar}
        className={`fixed left-0 right-0 top-[60px] z-30 border-b border-slate-200/85 bg-white/92 backdrop-blur-md transition-[transform,opacity] duration-200 ease-out will-change-transform dark:border-zinc-800/90 dark:bg-zinc-950/90 ${
          showFloatingBar
            ? 'pointer-events-auto translate-y-0 opacity-100 shadow-xs'
            : 'pointer-events-none -translate-y-2 opacity-0'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 px-5 py-2 sm:px-8">
          <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
            {data.all_issues_summary && (
              <button
                type="button"
                onClick={() => onChangeCategory('ALL')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition ${
                  selectedCategory === 'ALL'
                    ? 'border-[#0a4c75] bg-[#0a4c75] text-white dark:border-sky-400 dark:bg-sky-500 dark:text-zinc-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                }`}
              >
                <span>Tümü</span>
                <span className="tabular-nums opacity-80">
                  %{data.all_issues_summary.region_avg_pct.toFixed(1)}
                </span>
              </button>
            )}

            {data.categories_summary.map((cat) => {
              const isSelected = selectedCategory === cat.category
              const hasAnomaly = cat.anomaly_count > 0
              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => onChangeCategory(cat.category)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition ${
                    isSelected
                      ? 'border-[#0a4c75] bg-[#0a4c75] text-white dark:border-sky-400 dark:bg-sky-500 dark:text-zinc-950'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  {hasAnomaly && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-red-300 dark:bg-red-700' : 'bg-red-600'
                      }`}
                    />
                  )}
                  <span>{cat.short}</span>
                  <span className="tabular-nums opacity-80">%{cat.region_avg_pct.toFixed(1)}</span>
                </button>
              )
            })}
          </div>

          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {PLATFORMS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ZONE 1: Normal-Flow Hero Issue Selector (never mutates height -> 100% smooth scroll) */}
      <div className="space-y-5">
      <div
        ref={heroCardRef}
        className="rounded-2xl border border-slate-200/85 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] dark:border-zinc-800 dark:bg-zinc-900/90"
      >
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
              Sorun Merkezi
            </h1>
            <InfoTooltip
              align="left"
              text={`Aşağıdan bir sorun kategorisi seçin. Seçtiğiniz sorun, altındaki tüm harita, grafik, trend ve tablo verilerini birlikte günceller.${readOnly ? ' (Salt okunur analist önizlemesi)' : ''}`}
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-zinc-950">
            {PLATFORMS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPlatform(p.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  platform === p.key
                    ? 'bg-white text-[#0a4c75] shadow-2xs dark:bg-zinc-800 dark:text-sky-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {data.all_issues_summary && (
            <button
              type="button"
              onClick={() => onChangeCategory('ALL')}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                selectedCategory === 'ALL'
                  ? 'border-[#0a4c75] bg-[#0a4c75] text-white shadow-xs dark:border-sky-400 dark:bg-sky-500 dark:text-zinc-950'
                  : 'border-slate-200/80 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-200 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span
                  className={
                    selectedCategory === 'ALL'
                      ? 'text-white/80 dark:text-zinc-900/75'
                      : 'text-slate-500 dark:text-zinc-400'
                  }
                >
                  Tüm Sorunlar
                </span>
                {data.all_issues_summary.anomaly_count > 0 && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      selectedCategory === 'ALL' ? 'bg-red-300 dark:bg-red-700' : 'bg-red-600'
                    }`}
                  />
                )}
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums">
                %{data.all_issues_summary.region_avg_pct.toFixed(1)}
              </div>
            </button>
          )}

          {data.categories_summary.map((cat) => {
            const isSelected = selectedCategory === cat.category
            const hasAnomaly = cat.anomaly_count > 0
            return (
              <button
                key={cat.category}
                type="button"
                onClick={() => onChangeCategory(cat.category)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  isSelected
                    ? 'border-[#0a4c75] bg-[#0a4c75] text-white shadow-xs dark:border-sky-400 dark:bg-sky-500 dark:text-zinc-950'
                    : 'border-slate-200/80 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-200 dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span
                    className={`truncate ${
                      isSelected
                        ? 'text-white/80 dark:text-zinc-900/75'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {cat.short}
                  </span>
                  {hasAnomaly && (
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        isSelected ? 'bg-red-300 dark:bg-red-700' : 'bg-red-600'
                      }`}
                    />
                  )}
                </div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  %{cat.region_avg_pct.toFixed(1)}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* ZONE 2: Scoped Workspace */}
      <div className="space-y-5 rounded-3xl border border-slate-200/80 bg-white/55 p-4 sm:p-5 dark:border-zinc-800/80 dark:bg-zinc-900/40">
        {/* Scoped Issue Summary Strip */}
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/85 bg-white p-4 lg:grid-cols-12 lg:items-center dark:border-zinc-800 dark:bg-zinc-900">
          <div className="lg:col-span-4">
            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-zinc-500">
              İncelenen Sorun
            </div>
            <div className="mt-0.5 text-base font-semibold text-slate-900 dark:text-white">
              {data.selected_category_label}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-zinc-400">
              Bölge ort.{' '}
              <strong className="text-slate-800 dark:text-zinc-200">
                %{data.kpis.region_avg_pct.toFixed(1)}
              </strong>{' '}
              · {data.kpis.selected_neg_count} / {data.kpis.total_reviews} yorum
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:col-span-8 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                if (anomalyList.length === 1) {
                  onOpenBranchDiagnosis(anomalyList[0].branch_id, activeCategoryForDrill)
                } else if (anomalyList.length > 1) {
                  setStatusFilter('anomaly')
                  document
                    .getElementById('branches-table-card')
                    ?.scrollIntoView({ behavior: 'smooth' })
                } else if (peakBranchObj) {
                  onOpenBranchDiagnosis(peakBranchObj.branch_id, activeCategoryForDrill)
                }
              }}
              className="group/card rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-[#0a4c75]/50 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-sky-500/50 dark:hover:bg-zinc-900"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  Anomali Şubeler
                  <InfoTooltip
                    text={`Bu sorunda bölge ortalamasını +${data.rules.anomaly_delta_pp} puan aşan şubeler.`}
                  />
                </span>
                <ArrowRight className="h-3 w-3 text-slate-400 transition group-hover/card:translate-x-0.5 group-hover/card:text-[#0a4c75] dark:group-hover/card:text-sky-400" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-base font-semibold text-red-600 dark:text-red-400">
                  {anomalyList.length > 0 ? `${anomalyList.length} Şube` : 'Yok'}
                </span>
                {anomalyList.length > 0 && (
                  <span className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                    ({anomalyList[0].short_name} %{anomalyList[0].rate_pct.toFixed(1)})
                  </span>
                )}
              </div>
            </button>

            <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                Son Ay Değişimi
                <InfoTooltip text="Seçili sorunun bir önceki aya göre bölge ortalaması değişimi." />
              </div>
              <div className="mt-1 flex items-center gap-1.5 tabular-nums">
                <span
                  className={`text-base font-semibold ${
                    data.kpis.mom_delta_pp > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {data.kpis.mom_delta_pp > 0 ? '+' : ''}
                  {data.kpis.mom_delta_pp.toFixed(1)}p
                </span>
                {data.kpis.mom_delta_pp > 0 ? (
                  <TrendingUp className="h-4 w-4 text-red-600 dark:text-red-400" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={!onOpenProcesses || readOnly}
              onClick={() => onOpenProcesses?.()}
              className="group/proc rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-[#0a4c75]/50 hover:bg-white disabled:cursor-default disabled:hover:border-slate-200/70 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-sky-500/50 dark:hover:bg-zinc-900"
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                <span>Bu Sorundaki Süreç</span>
                {onOpenProcesses && !readOnly && (
                  <ArrowRight className="h-3 w-3 text-slate-400 transition group-hover/proc:translate-x-0.5 group-hover/proc:text-[#0a4c75] dark:group-hover/proc:text-sky-400" />
                )}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-base font-semibold text-slate-900 dark:text-white">
                  {data.kpis.selected_issue_open_cases} Aktif
                </span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  / {data.kpis.active_open_cases} toplam
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Equal-Height Map + %100 Comparison */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card
            className="lg:col-span-6"
            title="Bölge Haritası"
            tooltip="Ankara Çankaya şubelerinin seçili sorundaki durumu. Bir noktaya tıkladığınızda harita büyür ve şubenin tüm özet verilerini açar."
          >
            <BranchMap
              branches={data.map_branches}
              tableRows={data.table_rows}
              selectedBranchId={focusedBranchId}
              issueLabel={data.selected_category_label}
              height={400}
              onSelectBranch={(id) => setFocusedBranchId(id)}
              onOpenDiagnosis={(id, catOverride) =>
                onOpenBranchDiagnosis(id, catOverride || activeCategoryForDrill)
              }
            />
          </Card>

          <Card
            className="lg:col-span-6"
            title="Şube Oran Kıyaslaması (%100)"
            tooltip="Farklı yorum hacmindeki şubeleri adet yanılsaması olmadan %100 ölçeğinde kıyaslar. Detay için bir çubuğa tıklayın."
          >
            <Stacked100BarChart
              rows={data.stacked_100}
              issueLabel={data.selected_category_label}
              regionAvgPct={data.kpis.region_avg_pct}
              onSelectBranch={(id) => onOpenBranchDiagnosis(id, activeCategoryForDrill)}
            />
          </Card>
        </div>

        {/* Platform-Based Time Series */}
        <Card
          title={`Platform Bazında Aylık Trend · ${data.selected_category_label}`}
          tooltip="Sorunun yalnızca tek bir yemek platformunda mı yoksa tüm dijital kanallarda birlikte mi arttığını gösterir."
        >
          <PlatformTrendChart
            months={data.platform_time_series.months}
            platforms={data.platform_time_series.platforms}
            overall={data.platform_time_series.overall}
            height={270}
          />
        </Card>

        {/* Scrollable Interactive BI Table (No Back-and-Forth Pagination!) */}
        <div id="branches-table-card">
          <Card
            title={`Şubeler (${filteredTableRows.length})`}
            tooltip="Tüm şubeler tablo içinde kaydırılarak gezilebilir. Sütun başlıklarına tıklayarak sıralayabilirsiniz."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-950">
                  {(
                    [
                      { k: 'all', l: 'Tümü' },
                      { k: 'anomaly', l: 'Anomali' },
                      { k: 'chronic_region', l: 'Kronik' },
                      { k: 'normal', l: 'Normal' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.k}
                      type="button"
                      onClick={() => setStatusFilter(s.k)}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        statusFilter === s.k
                          ? 'bg-white text-[#0a4c75] shadow-2xs dark:bg-zinc-800 dark:text-sky-400'
                          : 'text-slate-600 dark:text-zinc-400'
                      }`}
                    >
                      {s.l}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                  <input
                    type="text"
                    value={globalFilter}
                    onChange={(e) => setGlobalFilter(e.target.value)}
                    placeholder="Şube ara..."
                    className="w-40 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-[#0a4c75] focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-sky-400"
                  />
                </div>

                <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-950">
                  <button
                    type="button"
                    onClick={() => setTableView('focused')}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      tableView === 'focused'
                        ? 'bg-white text-[#0a4c75] shadow-2xs dark:bg-zinc-800 dark:text-sky-400'
                        : 'text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    Seçili Sorun
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableView('matrix')}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      tableView === 'matrix'
                        ? 'bg-white text-[#0a4c75] shadow-2xs dark:bg-zinc-800 dark:text-sky-400'
                        : 'text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    6 Sorun
                  </button>
                </div>
              </div>
            }
          >
            <div className="max-h-[440px] overflow-auto rounded-xl border border-slate-100 dark:border-zinc-800/80">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm dark:bg-zinc-950/95">
                  {table.getHeaderGroups().map((hg) => (
                    <tr
                      key={hg.id}
                      className="border-b border-slate-200 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-400"
                    >
                      {hg.headers.map((header) => {
                        const canSort = header.column.getCanSort()
                        return (
                          <th key={header.id} className="px-3.5 py-3 font-medium">
                            {canSort ? (
                              <button
                                type="button"
                                onClick={header.column.getToggleSortingHandler()}
                                className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-zinc-100"
                              >
                                {flexRender(header.column.columnDef.header, header.getContext())}
                                <ArrowUpDown className="h-3 w-3 text-slate-400 dark:text-zinc-500" />
                              </button>
                            ) : (
                              flexRender(header.column.columnDef.header, header.getContext())
                            )}
                          </th>
                        )
                      })}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm dark:divide-zinc-800/80">
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className={`transition hover:bg-slate-50/90 dark:hover:bg-zinc-800/40 ${
                        focusedBranchId === row.original.branch_id
                          ? 'bg-sky-50/60 dark:bg-sky-950/30'
                          : ''
                      }`}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-3.5 py-3 align-middle">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {table.getRowModel().rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={columns.length}
                        className="py-8 text-center text-xs text-slate-400 dark:text-zinc-500"
                      >
                        Filtreye uygun şube bulunamadı.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
      </div>
    </>
  )
}
