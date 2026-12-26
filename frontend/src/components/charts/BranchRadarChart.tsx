import { useMemo } from 'react'
import type * as echarts from 'echarts'
import { useTheme } from '../../context/ThemeContext'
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
  const isDark = theme === 'dark'

  const option = useMemo<echarts.EChartsOption>(() => {
    const highest = categories.length
      ? Math.max(...categories.map((c) => Math.max(c.rate_pct, c.region_avg_pct ?? 0)))
      : 0
    const maxVal = Math.min(100, Math.max(40, Math.ceil((highest + 5) / 20) * 20))

    // Untitled UI neutral radar palette synced with src/styles/theme.css
    const axisText = isDark ? '#a3a3a3' : '#525252'
    const splitLine = isDark ? 'rgba(255,255,255,0.08)' : '#e5e5e5'
    const branchColor = isDark ? '#fafafa' : '#171717'
    const regionColor = isDark ? '#525252' : '#a3a3a3'

    return {
      animationDuration: 550,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'item',
        backgroundColor: isDark ? '#171717' : '#ffffff',
        borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#e5e5e5',
        borderWidth: 1,
        extraCssText: isDark
          ? 'border-radius:10px;box-shadow:0 12px 28px -8px rgba(0,0,0,0.65);'
          : 'border-radius:10px;box-shadow:0 10px 24px -8px rgba(10,13,18,0.14);',
        textStyle: { color: isDark ? '#fafafa' : '#171717', fontSize: 12 },
      },
      legend: {
        bottom: 0,
        textStyle: { color: axisText, fontSize: 11.5 },
      },
      radar: {
        center: ['50%', '46%'],
        radius: '64%',
        splitNumber: 4,
        indicator: categories.map((c) => ({ name: c.short, max: maxVal })),
        axisName: {
          color: axisText,
          fontSize: 11,
          fontWeight: 500,
        },
        splitArea: {
          areaStyle: {
            color: isDark
              ? ['rgba(255,255,255,0.025)', 'rgba(255,255,255,0)']
              : ['rgba(244,244,245,0.55)', 'rgba(255,255,255,0)'],
          },
        },
        splitLine: { lineStyle: { color: splitLine } },
        axisLine: { lineStyle: { color: splitLine } },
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
              lineStyle: { width: 2.25, color: branchColor },
              itemStyle: { color: branchColor },
              areaStyle: { color: isDark ? 'rgba(244,244,245,0.12)' : 'rgba(24,24,27,0.10)' },
            },
            {
              value: categories.map((c) => c.region_avg_pct ?? 0),
              name: 'Bölge Ort.',
              symbol: 'none',
              lineStyle: { width: 1.75, type: 'dashed', color: regionColor },
              itemStyle: { color: regionColor },
              areaStyle: { color: 'transparent' },
            },
          ],
        },
      ],
    }
  }, [branchName, categories, isDark])

  return <EChartBox option={option} height={height} />
}
