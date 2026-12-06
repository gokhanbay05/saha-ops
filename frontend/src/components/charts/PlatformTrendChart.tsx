import { useMemo } from 'react'
import type * as echarts from 'echarts'
import type { PlatformSeries, TimePoint } from '../../types/api'
import { useTheme } from '../../context/ThemeContext'
import { EChartBox } from './EChartBox'

const PLATFORM_COLORS: Record<string, string> = {
  yemeksepeti: '#e11d48',
  trendyol: '#ea580c',
  migros: '#0284c7',
}

interface PlatformTrendChartProps {
  months: string[]
  platforms: PlatformSeries[]
  overall?: TimePoint[]
  height?: number
}

export function PlatformTrendChart({
  months,
  platforms,
  overall,
  height = 280,
}: PlatformTrendChartProps) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  const option = useMemo<echarts.EChartsOption>(() => {
    const axisText = isDark ? '#a1a1aa' : '#64748b'
    const axisLine = isDark ? '#3f3f46' : '#cbd5e1'
    const splitLine = isDark ? '#27272a' : '#f1f5f9'

    const series: echarts.SeriesOption[] = platforms.map((p) => ({
      name: p.label,
      type: 'line',
      smooth: 0.25,
      connectNulls: true,
      symbol: 'circle',
      symbolSize: 7,
      lineStyle: { width: 2.5, color: PLATFORM_COLORS[p.key] || '#38bdf8' },
      itemStyle: { color: PLATFORM_COLORS[p.key] || '#38bdf8' },
      data: p.points.map((pt) => ({
        value: pt.rate_pct,
        neg_count: pt.neg_count,
        total: pt.total,
        low_sample: pt.low_sample,
      })),
    }))

    if (overall && overall.length > 0) {
      series.push({
        name: 'Tüm Kanallar Ort.',
        type: 'line',
        smooth: 0.25,
        connectNulls: true,
        symbol: 'none',
        lineStyle: { width: 1.75, type: 'dashed', color: isDark ? '#a1a1aa' : '#64748b' },
        itemStyle: { color: isDark ? '#a1a1aa' : '#64748b' },
        data: overall.map((pt) => ({
          value: pt.rate_pct,
          neg_count: pt.neg_count,
          total: pt.total,
        })),
      })
    }

    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? '#18181b' : '#ffffff',
        borderColor: isDark ? '#3f3f46' : '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: isDark ? '#f4f4f5' : '#0f172a', fontSize: 12 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          if (list.length === 0) return ''
          const header = `<div style="font-weight:600;margin-bottom:6px;">${list[0].axisValue}</div>`
          const rows = list
            .map(
              (item: {
                seriesName: string
                color: string
                data?: { value: number | null; neg_count: number; total: number; low_sample?: boolean }
              }) => {
                const d = item.data
                if (!d || d.value === null || d.value === undefined) {
                  return `<div style="display:flex;justify-content:space-between;gap:14px;color:${axisText};font-size:12px;">
                    <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${item.color};margin-right:6px;"></span>${item.seriesName}</span>
                    <span>Veri yok (n=${d?.total ?? 0})</span>
                  </div>`
                }
                const lowNote = d.low_sample ? ' · düşük veri' : ''
                return `<div style="display:flex;justify-content:space-between;gap:14px;font-size:12px;margin-bottom:2px;">
                  <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${item.color};margin-right:6px;"></span>${item.seriesName}</span>
                  <strong>%${d.value.toFixed(1)} <span style="font-weight:400;color:${axisText}">(${d.neg_count}/${d.total}${lowNote})</span></strong>
                </div>`
              },
            )
            .join('')
          return header + rows
        },
      },
      legend: {
        top: 0,
        left: 0,
        icon: 'roundRect',
        itemWidth: 12,
        itemHeight: 4,
        textStyle: { color: axisText, fontSize: 12 },
      },
      grid: { top: 42, left: 44, right: 18, bottom: 28 },
      xAxis: {
        type: 'category',
        data: months,
        axisLine: { lineStyle: { color: axisLine } },
        axisTick: { show: false },
        axisLabel: { color: axisText, fontSize: 11.5 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: (val) => Math.min(100, Math.ceil((val.max + 10) / 10) * 10),
        axisLabel: { color: axisText, fontSize: 11.5, formatter: '%{value}' },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series,
    }
  }, [months, platforms, overall, isDark])

  return <EChartBox option={option} height={height} />
}
