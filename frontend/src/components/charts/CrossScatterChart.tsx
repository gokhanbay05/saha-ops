import { useMemo } from 'react'
import type * as echarts from 'echarts'
import type { BranchDiagnosisResponse } from '../../types/api'
import { useTheme } from '../../context/ThemeContext'
import { EChartBox } from './EChartBox'

interface CrossScatterChartProps {
  cross: BranchDiagnosisResponse['cross_analysis']
  mode: 'branches' | 'monthly'
  selectedBranchName: string
  categoryLabel: string
  height?: number
}

export function CrossScatterChart({
  cross,
  mode,
  selectedBranchName,
  categoryLabel,
  height = 310,
}: CrossScatterChartProps) {
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  const activePoints =
    mode === 'branches' && cross.branch_points && cross.branch_points.length > 0
      ? cross.branch_points
      : cross.points

  const activeReg =
    mode === 'branches' && cross.branch_regression
      ? cross.branch_regression
      : cross.regression

  const option = useMemo<echarts.EChartsOption>(() => {
    const selectedPts = activePoints.filter((p) => p.is_selected)
    const peerPts = activePoints.filter((p) => !p.is_selected)
    const showLabels = mode === 'branches'

    const axisText = isDark ? '#a1a1aa' : '#64748b'
    const axisLine = isDark ? '#3f3f46' : '#cbd5e1'
    const splitLine = isDark ? '#27272a' : '#f1f5f9'

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: isDark ? '#18181b' : '#ffffff',
        borderColor: isDark ? '#3f3f46' : '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: isDark ? '#f4f4f5' : '#0f172a', fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as {
            seriesType?: string
            data?: { raw?: BranchDiagnosisResponse['cross_analysis']['points'][0] }
          }
          if (p.seriesType === 'line' || !p.data?.raw) {
            return `<div><strong>Eğilim Çizgisi</strong><br/>Korelasyon r = ${activeReg.r} · R² = ${activeReg.r_squared}</div>`
          }
          const raw = p.data.raw
          return `
            <div style="min-width:195px;">
              <div style="font-weight:600;margin-bottom:4px;">${raw.branch_name} · ${raw.month_label}</div>
              <div style="font-size:12px;color:${axisText};">${cross.x_metric_meta.label}: <strong style="color:${isDark ? '#fff' : '#0f172a'}">${raw.x} ${cross.x_metric_meta.unit}</strong></div>
              <div style="font-size:12px;color:${axisText};">${categoryLabel}: <strong style="color:#ef4444">%${raw.y.toFixed(1)}</strong> (${raw.neg_count}/${raw.review_count})</div>
            </div>
          `
        },
      },
      legend: {
        top: 0,
        left: 0,
        textStyle: { color: axisText, fontSize: 11.5 },
      },
      grid: { top: 44, left: 50, right: 24, bottom: 44 },
      xAxis: {
        type: 'value',
        name: `${cross.x_metric_meta.label} (${cross.x_metric_meta.unit})`,
        nameLocation: 'middle',
        nameGap: 28,
        nameTextStyle: { color: axisText, fontSize: 11.5 },
        scale: true,
        axisLine: { lineStyle: { color: axisLine } },
        axisLabel: { color: axisText, fontSize: 11 },
        splitLine: { lineStyle: { color: splitLine } },
      },
      yAxis: {
        type: 'value',
        name: 'Şikâyet (%)',
        nameTextStyle: { color: axisText, fontSize: 11.5 },
        min: 0,
        axisLabel: { color: axisText, fontSize: 11, formatter: '%{value}' },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series: [
        {
          name: selectedBranchName,
          type: 'scatter',
          z: 5,
          symbolSize: showLabels ? 16 : 12,
          itemStyle: {
            color: '#ef4444',
            opacity: 0.95,
            borderColor: isDark ? '#18181b' : '#ffffff',
            borderWidth: 2,
          },
          label: showLabels
            ? {
                show: true,
                position: 'top',
                distance: 6,
                fontSize: 11,
                fontWeight: 700,
                color: isDark ? '#fca5a5' : '#b91c1c',
                formatter: (p: { data?: unknown }) =>
                  ((p.data as { raw?: { branch_name?: string } })?.raw?.branch_name) || '',
              }
            : { show: false },
          data: selectedPts.map((pt) => ({ value: [pt.x, pt.y], raw: pt })),
          markLine:
            cross.region_x_avg !== undefined && cross.region_y_avg !== undefined
              ? {
                  symbol: 'none',
                  silent: true,
                  lineStyle: { type: 'dotted', color: isDark ? '#52525b' : '#94a3b8', width: 1.2 },
                  label: { fontSize: 10, color: axisText },
                  data: [
                    { xAxis: cross.region_x_avg, label: { formatter: 'Bölge Ort.' } },
                    { yAxis: cross.region_y_avg, label: { formatter: `Ort. %${cross.region_y_avg}` } },
                  ],
                }
              : undefined,
        },
        {
          name: 'Diğer Bölge Şubeleri',
          type: 'scatter',
          z: 3,
          symbolSize: showLabels ? 12 : 9,
          itemStyle: {
            color: isDark ? '#38bdf8' : '#0a4c75',
            opacity: showLabels ? 0.65 : 0.42,
            borderColor: isDark ? '#18181b' : '#ffffff',
            borderWidth: 1.5,
          },
          label: showLabels
            ? {
                show: true,
                position: 'top',
                distance: 4,
                fontSize: 10.5,
                color: isDark ? '#a1a1aa' : '#475569',
                formatter: (p: { data?: unknown }) =>
                  ((p.data as { raw?: { branch_name?: string } })?.raw?.branch_name) || '',
              }
            : { show: false },
          data: peerPts.map((pt) => ({ value: [pt.x, pt.y], raw: pt })),
        },
        {
          name: `Eğilim (r=${activeReg.r.toFixed(2)}, R²=${activeReg.r_squared.toFixed(2)})`,
          type: 'line',
          symbol: 'none',
          lineStyle: { color: isDark ? '#e4e4e7' : '#0f172a', width: 1.8, type: 'dashed' },
          data: activeReg.line_points,
        },
      ],
    }
  }, [activePoints, activeReg, cross, mode, selectedBranchName, categoryLabel, isDark])

  return <EChartBox option={option} height={height} />
}
