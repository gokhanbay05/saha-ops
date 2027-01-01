import { useMemo } from 'react'
import type * as echarts from 'echarts'
import type { PlatformSeries, TimePoint } from '../../types/api'
import { useTheme } from '../../context/ThemeContext'
import { getChartTokens } from '../../lib/chartTokens'
import { EChartBox } from './EChartBox'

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

  const option = useMemo<echarts.EChartsOption>(() => {
    const t = getChartTokens()
    const palette: Record<string, string> = {
      yemeksepeti: t.platformYemeksepeti,
      trendyol: t.platformTrendyol,
      migros: t.platformMigros,
    }

    const series: echarts.SeriesOption[] = platforms.map((p) => {
      const color = palette[p.key] || t.statusNormal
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
              ? { color: t.surface, borderColor: color, borderWidth: 2 }
              : { color, borderColor: t.surface, borderWidth: 1.5 },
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
        lineStyle: { width: 1.75, type: 'dashed', color: t.textPrimary },
        itemStyle: { color: t.textPrimary },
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
        backgroundColor: t.surfaceElevated,
        borderColor: t.border,
        borderWidth: 1,
        padding: [10, 12],
        extraCssText: `border-radius:10px;box-shadow:${t.tooltipShadow};`,
        textStyle: { color: t.textPrimary, fontSize: 12 },
        axisPointer: {
          lineStyle: { color: t.axisLine, type: 'dashed' },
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
                  return `<div style="display:flex;justify-content:space-between;gap:14px;color:${t.textMuted};font-size:12px;margin-bottom:3px;">
                    <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${item.color};margin-right:6px;"></span>${item.seriesName}</span>
                    <span>Veri yok</span>
                  </div>`
                }
                const ciText =
                  d.low_sample && d.ci_low != null && d.ci_high != null
                    ? `<div style="font-size:10.5px;color:${t.textMuted};margin-left:14px;margin-top:1px;">Düşük örneklem (n=${d.total}) · Wilson %95 GA: %${d.ci_low}–%${d.ci_high}</div>`
                    : ''
                return `<div style="margin-bottom:4px;font-variant-numeric:tabular-nums;">
                  <div style="display:flex;justify-content:space-between;gap:16px;font-size:12px;">
                    <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;${d.low_sample ? `border:2px solid ${item.color};background:transparent;` : `background:${item.color};`}margin-right:6px;"></span>${item.seriesName}</span>
                    <strong>%${d.value.toFixed(1)} <span style="font-weight:500;color:${t.textMuted}">(${d.neg_count}/${d.total} yorum)</span></strong>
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
        textStyle: { color: t.textMuted, fontSize: 12 },
      },
      grid: { top: 42, left: 46, right: 18, bottom: 28 },
      xAxis: {
        type: 'category',
        data: months,
        axisLine: { lineStyle: { color: t.axisLine } },
        axisTick: { show: false },
        axisLabel: { color: t.textMuted, fontSize: 11.5 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: (val) => {
          const safeMax = Number.isFinite(val.max) ? val.max : 0
          return Math.min(100, Math.max(40, Math.ceil((safeMax + 5) / 20) * 20))
        },
        interval: 20,
        axisLabel: { color: t.textMuted, fontSize: 11.5, formatter: '%{value}' },
        splitLine: { lineStyle: { color: t.splitLine } },
      },
      series,
    }
  }, [months, platforms, overall, theme])

  return <EChartBox option={option} height={height} />
}
