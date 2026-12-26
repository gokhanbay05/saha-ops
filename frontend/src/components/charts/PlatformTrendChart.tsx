import { useMemo } from 'react'
import type * as echarts from 'echarts'
import type { PlatformSeries, TimePoint } from '../../types/api'
import { useTheme } from '../../context/ThemeContext'
import { EChartBox } from './EChartBox'

const PLATFORM_COLORS_LIGHT: Record<string, string> = {
  yemeksepeti: '#e11d48',
  trendyol: '#ea580c',
  migros: '#2563eb',
}

const PLATFORM_COLORS_DARK: Record<string, string> = {
  yemeksepeti: '#f43f5e',
  trendyol: '#fb923c',
  migros: '#60a5fa',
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
    // Untitled UI neutral palette synced with src/styles/theme.css
    const primaryText = isDark ? '#fafafa' : '#171717'
    const axisText = isDark ? '#a3a3a3' : '#737373'
    const axisLine = isDark ? 'rgba(255,255,255,0.08)' : '#e5e5e5'
    const splitLine = isDark ? 'rgba(255,255,255,0.06)' : '#f5f5f5'
    const surfaceBg = isDark ? '#0a0a0a' : '#ffffff'
    const tooltipBg = isDark ? '#171717' : '#ffffff'
    const tooltipBorder = isDark ? 'rgba(255,255,255,0.12)' : '#e5e5e5'
    const overallColor = isDark ? '#fafafa' : '#171717'
    const palette = isDark ? PLATFORM_COLORS_DARK : PLATFORM_COLORS_LIGHT

    const series: echarts.SeriesOption[] = platforms.map((p) => {
      const color = palette[p.key] || (isDark ? '#47cd89' : '#079455')
      const plotted = p.points.filter((pt) => pt.rate_pct !== null && pt.rate_pct !== undefined)
      const lowCount = plotted.filter((pt) => pt.low_sample).length
      const mostlyLowSample = plotted.length > 0 && lowCount / plotted.length >= 0.5

      return {
        name: p.label,
        type: 'line',
        smooth: 0.25,
        connectNulls: true,
        lineStyle: {
          width: mostlyLowSample ? 2 : 2.5,
          type: mostlyLowSample ? 'dashed' : 'solid',
          color,
          opacity: mostlyLowSample ? 0.8 : 1,
        },
        itemStyle: { color },
        data: p.points.map((pt) => {
          const isLow = Boolean(pt.low_sample)
          return {
            value: pt.rate_pct,
            neg_count: pt.neg_count,
            total: pt.total,
            low_sample: isLow,
            ci_low: pt.ci_low,
            ci_high: pt.ci_high,
            // Hollow circle distinguishes low-sample points visually from solid reliable points
            symbol: isLow ? 'emptyCircle' : 'circle',
            symbolSize: isLow ? 8 : 7,
            itemStyle: isLow
              ? { color: surfaceBg, borderColor: color, borderWidth: 2 }
              : { color, borderColor: surfaceBg, borderWidth: 1.5 },
          }
        }),
      }
    })

    if (overall && overall.length > 0) {
      series.push({
        name: 'Tüm Kanallar Ort.',
        type: 'line',
        smooth: 0.25,
        connectNulls: true,
        symbol: 'none',
        lineStyle: { width: 1.75, type: 'dashed', color: overallColor },
        itemStyle: { color: overallColor },
        data: overall.map((pt) => ({
          value: pt.rate_pct,
          neg_count: pt.neg_count,
          total: pt.total,
        })),
      })
    }

    return {
      animation: true,
      animationDuration: 550,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        padding: [10, 12],
        extraCssText: isDark
          ? 'border-radius:10px;box-shadow:0 12px 28px -8px rgba(0,0,0,0.65);'
          : 'border-radius:10px;box-shadow:0 10px 24px -8px rgba(10,13,18,0.14);',
        textStyle: { color: primaryText, fontSize: 12 },
        axisPointer: {
          lineStyle: { color: axisLine, type: 'dashed' },
        },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          if (list.length === 0) return ''
          const header = `<div style="font-weight:700;margin-bottom:7px;font-size:12.5px;">${list[0].axisValue}</div>`
          const rows = list
            .map(
              (item: {
                seriesName: string
                color: string
                data?: {
                  value: number | null
                  neg_count: number
                  total: number
                  low_sample?: boolean
                  ci_low?: number | null
                  ci_high?: number | null
                }
              }) => {
                const d = item.data
                if (!d || d.value === null || d.value === undefined) {
                  return `<div style="display:flex;justify-content:space-between;gap:14px;color:${axisText};font-size:12px;margin-bottom:3px;">
                    <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${item.color};margin-right:6px;"></span>${item.seriesName}</span>
                    <span>Veri yok</span>
                  </div>`
                }
                const ciText =
                  d.low_sample && d.ci_low != null && d.ci_high != null
                    ? `<div style="font-size:10.5px;color:${axisText};margin-left:14px;margin-top:1px;">Düşük örneklem (n=${d.total}) · Wilson %95 GA: %${d.ci_low}–%${d.ci_high}</div>`
                    : ''
                return `<div style="margin-bottom:4px;font-variant-numeric:tabular-nums;">
                  <div style="display:flex;justify-content:space-between;gap:16px;font-size:12px;">
                    <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;${d.low_sample ? `border:2px solid ${item.color};background:transparent;` : `background:${item.color};`}margin-right:6px;"></span>${item.seriesName}</span>
                    <strong>%${d.value.toFixed(1)} <span style="font-weight:500;color:${axisText}">(${d.neg_count}/${d.total} yorum)</span></strong>
                  </div>
                  ${ciText}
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
        itemGap: 16,
        textStyle: { color: axisText, fontSize: 12 },
      },
      grid: { top: 42, left: 46, right: 18, bottom: 28 },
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
        max: (val) => {
          const safeMax = Number.isFinite(val.max) ? val.max : 0
          return Math.min(100, Math.max(40, Math.ceil((safeMax + 5) / 20) * 20))
        },
        interval: 20,
        axisLabel: { color: axisText, fontSize: 11.5, formatter: '%{value}' },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series,
    }
  }, [months, platforms, overall, isDark])

  return <EChartBox option={option} height={height} />
}
