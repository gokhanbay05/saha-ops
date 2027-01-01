import { useMemo } from 'react'
import type * as echarts from 'echarts'
import { useTheme } from '../../context/ThemeContext'
import { getChartTokens } from '../../lib/chartTokens'
import { EChartBox } from './EChartBox'

interface BranchCategoryMetric {
  category: string
  short: string
  label: string
  rate_pct: number
  region_avg_pct?: number
  status: string
}

interface BranchRadarChartProps {
  branchName: string
  categories: BranchCategoryMetric[]
  height?: number
}

export function BranchRadarChart({
  branchName,
  categories,
  height = 290,
}: BranchRadarChartProps) {
  const { theme } = useTheme()

  const option = useMemo<echarts.EChartsOption>(() => {
    const highest = categories.length
      ? Math.max(...categories.map((c) => Math.max(c.rate_pct, c.region_avg_pct ?? 0)))
      : 0
    const maxVal = Math.min(100, Math.max(40, Math.ceil((highest + 5) / 20) * 20))

    const t = getChartTokens()

    return {
      animationDuration: 550,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'item',
        backgroundColor: t.surfaceElevated,
        borderColor: t.border,
        borderWidth: 1,
        extraCssText: `border-radius:10px;box-shadow:${t.tooltipShadow};`,
        textStyle: { color: t.textPrimary, fontSize: 12 },
      },
      legend: {
        bottom: 0,
        textStyle: { color: t.textMuted, fontSize: 11.5 },
      },
      radar: {
        center: ['50%', '46%'],
        radius: '64%',
        splitNumber: 4,
        indicator: categories.map((c) => ({ name: c.short, max: maxVal })),
        axisName: {
          color: t.textMuted,
          fontSize: 11,
          fontWeight: 500,
        },
        splitArea: {
          areaStyle: {
            color: [t.radarBand, 'transparent'],
          },
        },
        splitLine: { lineStyle: { color: t.axisLine } },
        axisLine: { lineStyle: { color: t.axisLine } },
      },
      series: [
        {
          type: 'radar',
          data: [
            {
              value: categories.map((c) => c.rate_pct),
              name: branchName,
              symbol: 'circle',
              symbolSize: 6,
              lineStyle: { width: 2.25, color: t.textPrimary },
              itemStyle: { color: t.textPrimary },
              areaStyle: { color: t.radarFill },
            },
            {
              value: categories.map((c) => c.region_avg_pct ?? 0),
              name: 'Bölge Ort.',
              symbol: 'none',
              lineStyle: { width: 1.75, type: 'dashed', color: t.radarRegion },
              itemStyle: { color: t.radarRegion },
              areaStyle: { color: 'transparent' },
            },
          ],
        },
      ],
    }
  }, [branchName, categories, theme])

  return <EChartBox option={option} height={height} />
}
