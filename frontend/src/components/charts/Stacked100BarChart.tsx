import { useMemo, useState } from 'react'
import type * as echarts from 'echarts'
import type { Stacked100Row } from '../../types/api'
import { useTheme } from '../../context/ThemeContext'
import { EChartBox } from './EChartBox'

interface Stacked100BarChartProps {
  rows: Stacked100Row[]
  issueLabel: string
  regionAvgPct: number
  onSelectBranch: (branchId: number) => void
}

export function Stacked100BarChart({
  rows,
  issueLabel,
  regionAvgPct,
  onSelectBranch,
}: Stacked100BarChartProps) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'
  const [showAll, setShowAll] = useState(false)
  const hasMany = rows.length > 8
  const visibleRows = hasMany && !showAll ? rows.slice(0, 8) : rows
  const chartHeight = showAll ? Math.max(375, visibleRows.length * 42 + 64) : 375

  const option = useMemo<echarts.EChartsOption>(() => {
    const names = visibleRows.map((r) => `${r.short_name} (${r.total_reviews})`)
    const axisText = isDark ? '#d4d4d8' : '#1e293b'
    const mutedText = isDark ? '#a1a1aa' : '#64748b'
    const splitLine = isDark ? '#27272a' : '#f1f5f9'

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: isDark ? '#18181b' : '#ffffff',
        borderColor: isDark ? '#3f3f46' : '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: isDark ? '#f4f4f5' : '#0f172a', fontSize: 12 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          if (!list.length) return ''
          const idx = list[0].dataIndex as number
          const row = visibleRows[idx]
          if (!row) return ''
          return `
            <div style="min-width:205px;">
              <div style="font-weight:600;margin-bottom:6px;">${row.short_name} (${row.total_reviews} yorum)</div>
              <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
                <span style="color:#ef4444;">● ${issueLabel}</span>
                <strong>%${row.selected_pct.toFixed(1)} (${row.selected_count})</strong>
              </div>
              <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
                <span style="color:${mutedText};">● Başka Şikâyetler</span>
                <span>%${row.other_neg_pct.toFixed(1)} (${row.other_neg_count})</span>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#10b981;">● Olumlu Yorumlar</span>
                <span>%${row.clean_pct.toFixed(1)} (${row.clean_count})</span>
              </div>
            </div>
          `
        },
      },
      legend: { show: false },
      grid: { top: 34, left: 132, right: 18, bottom: 24 },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: { color: mutedText, fontSize: 11, formatter: '%{value}' },
        splitLine: { lineStyle: { color: splitLine } },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: names,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: axisText, fontSize: 11.5 },
      },
      series: [
        {
          name: issueLabel,
          type: 'bar',
          stack: 'total',
          barWidth: 22,
          data: visibleRows.map((r) => ({
            value: r.selected_pct,
            branchId: r.branch_id,
            itemStyle: {
              color:
                r.status === 'anomaly'
                  ? '#dc2626'
                  : r.status === 'chronic_region'
                    ? '#f59e0b'
                    : isDark
                      ? '#38bdf8'
                      : '#0a4c75',
              borderRadius: [4, 0, 0, 4],
            },
          })),
          label: {
            show: true,
            position: 'inside',
            color: '#ffffff',
            fontWeight: 600,
            fontSize: 11,
            formatter: (p: { value?: unknown }) =>
              Number(p.value) >= 14 ? `%${Number(p.value).toFixed(1)}` : '',
          },
          markLine: {
            symbol: 'none',
            silent: true,
            lineStyle: { type: 'dashed', color: isDark ? '#e4e4e7' : '#0f172a', width: 1.5 },
            label: {
              formatter: `Bölge Ort. %${regionAvgPct.toFixed(1)}`,
              position: 'start',
              distance: 6,
              color: isDark ? '#f4f4f5' : '#0f172a',
              backgroundColor: isDark ? '#27272a' : '#f8fafc',
              padding: [2, 6],
              borderRadius: 4,
              fontSize: 10.5,
              fontWeight: 600,
            },
            data: [{ xAxis: regionAvgPct }],
          },
        },
        {
          name: 'Başka Şikâyetler',
          type: 'bar',
          stack: 'total',
          barWidth: 22,
          itemStyle: { color: isDark ? '#3f3f46' : '#cbd5e1' },
          data: visibleRows.map((r) => ({ value: r.other_neg_pct, branchId: r.branch_id })),
        },
        {
          name: 'Olumlu Yorumlar',
          type: 'bar',
          stack: 'total',
          barWidth: 22,
          itemStyle: { color: isDark ? '#065f46' : '#bbf7d0', borderRadius: [0, 4, 4, 0] },
          data: visibleRows.map((r) => ({ value: r.clean_pct, branchId: r.branch_id })),
        },
      ],
    }
  }, [visibleRows, issueLabel, regionAvgPct, isDark])

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-600" />
            Anomali
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
            Kronik
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-300 dark:bg-zinc-600" />
            Başka Şikâyetler
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-200 dark:bg-emerald-800" />
            Olumlu
          </span>
        </div>

        {hasMany && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="font-medium text-[#0a4c75] hover:underline dark:text-sky-400"
          >
            {showAll ? 'İlk 8 şubeyi göster' : `Tüm ${rows.length} şubeyi göster`}
          </button>
        )}
      </div>

      <div className={showAll ? 'max-h-[400px] overflow-y-auto pr-1' : ''}>
        <EChartBox
          option={option}
          height={chartHeight}
          onChartClick={(params: unknown) => {
            const p = params as { data?: { branchId?: number } }
            if (p?.data?.branchId) {
              onSelectBranch(p.data.branchId)
            }
          }}
        />
      </div>
    </div>
  )
}
