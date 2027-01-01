import { useMemo } from 'react'
import type * as echarts from 'echarts'
import type { BranchDiagnosisResponse } from '../../types/api'
import { useTheme } from '../../context/ThemeContext'
import { getChartTokens } from '../../lib/chartTokens'
import { EChartBox } from './EChartBox'

interface CrossScatterChartProps {
  cross: BranchDiagnosisResponse['cross_analysis']
  selectedBranchName: string
  categoryLabel: string
  height?: number
  onSelectBranch?: (branchId: number) => void
}

export function CrossScatterChart({
  cross,
  selectedBranchName,
  categoryLabel,
  height = 330,
  onSelectBranch,
}: CrossScatterChartProps) {
  const { theme } = useTheme()

  const activePoints =
    cross.branch_points && cross.branch_points.length > 0 ? cross.branch_points : cross.points
  const activeReg = cross.branch_regression ?? cross.regression

  const option = useMemo<echarts.EChartsOption>(() => {
    const selectedPts = activePoints.filter((p) => p.is_selected)
    const peerPts = activePoints.filter((p) => !p.is_selected)

    // Selective labeling prevents overplotting: label only selected + best peer + worst peer
    const sortedPeers = [...peerPts].sort((a, b) => a.y - b.y)
    const labeledPeerIds = new Set<number>()
    if (sortedPeers.length > 0) labeledPeerIds.add(sortedPeers[0].branch_id)
    if (sortedPeers.length > 1) labeledPeerIds.add(sortedPeers[sortedPeers.length - 1].branch_id)

    const step =
      cross.x_metric === 'orders_per_staff'
        ? 5
        : cross.x_metric === 'avg_prep_minutes'
          ? 2
          : cross.x_metric === 'daily_orders'
            ? 50
            : 5

    const xs = activePoints.map((p) => p.x)
    const ys = activePoints.map((p) => p.y)
    const axisMinX = xs.length
      ? Math.max(0, Math.floor((Math.min(...xs) - step * 0.25) / step) * step)
      : 0
    const rawMaxX = xs.length
      ? Math.ceil((Math.max(...xs) + step * 0.25) / step) * step
      : step * 8
    const axisMaxX = rawMaxX > axisMinX ? rawMaxX : axisMinX + step
    const axisMaxY = ys.length
      ? Math.min(100, Math.max(40, Math.ceil((Math.max(...ys) + 5) / 20) * 20))
      : 80

    const regX = cross.region_x_avg
    const regY = cross.region_y_avg

    const t = getChartTokens()
    const trendLineColor = theme === 'dark' ? t.textMuted : t.textPrimary

    const getSemanticColor = (y: number) => {
      if (regY === undefined) return t.statusNormal
      if (y >= regY + 5) return t.statusCritical
      if (y > regY) return t.statusWarning
      return t.statusNormal
    }

    return {
      animation: true,
      animationDuration: 550,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'item',
        backgroundColor: t.surfaceElevated,
        borderColor: t.border,
        borderWidth: 1,
        padding: [10, 12],
        extraCssText: `border-radius:10px;box-shadow:${t.tooltipShadow};`,
        textStyle: { color: t.textPrimary, fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as {
            seriesType?: string
            data?: { raw?: BranchDiagnosisResponse['cross_analysis']['points'][0] }
          }
          if (p.seriesType === 'line' || !p.data?.raw) {
            return `<div style="font-variant-numeric:tabular-nums;"><strong>Eğilim Çizgisi</strong><br/>r = ${activeReg.r.toFixed(2)} · R² = ${activeReg.r_squared.toFixed(2)}</div>`
          }
          const raw = p.data.raw
          const rateColor = getSemanticColor(raw.y)
          return `
            <div style="min-width:210px;font-variant-numeric:tabular-nums;">
              <div style="font-weight:700;margin-bottom:5px;font-size:12.5px;">${raw.branch_name}</div>
              <div style="font-size:12px;color:${t.textMuted};margin-bottom:3px;">${cross.x_metric_meta.label}: <strong style="color:${t.textPrimary}">${raw.x} ${cross.x_metric_meta.unit}</strong></div>
              <div style="font-size:12px;color:${t.textMuted};">${categoryLabel}: <strong style="color:${rateColor}">%${raw.y.toFixed(1)} (${raw.neg_count}/${raw.review_count})</strong></div>
              <div style="font-size:10.5px;color:${t.textMuted};margin-top:5px;">Bu şubeye geçmek için tıklayın</div>
            </div>
          `
        },
      },
      legend: {
        top: 0,
        right: 8,
        textStyle: { color: t.textMuted, fontSize: 11.5 },
      },
      grid: { top: 52, left: 52, right: 26, bottom: 46 },
      xAxis: {
        type: 'value',
        name: `${cross.x_metric_meta.label} (${cross.x_metric_meta.unit})`,
        nameLocation: 'middle',
        nameGap: 28,
        nameTextStyle: { color: t.textMuted, fontSize: 11.5 },
        min: axisMinX,
        max: axisMaxX,
        interval: step,
        axisLine: { lineStyle: { color: t.axisLine } },
        axisLabel: { color: t.textMuted, fontSize: 11 },
        splitLine: { lineStyle: { color: t.splitLine } },
      },
      yAxis: {
        type: 'value',
        name: 'Şikâyet (%)',
        nameGap: 14,
        nameTextStyle: { color: t.textMuted, fontSize: 11.5 },
        min: 0,
        max: axisMaxY,
        interval: 20,
        axisLabel: { color: t.textMuted, fontSize: 11, formatter: '%{value}' },
        splitLine: { lineStyle: { color: t.splitLine } },
      },
      series: [
        {
          name: selectedBranchName,
          type: 'scatter',
          z: 6,
          symbolSize: 16,
          cursor: 'pointer',
          itemStyle: {
            color: t.statusCritical,
            opacity: 1,
            borderColor: t.textPrimary,
            borderWidth: 2.5,
            shadowBlur: 10,
            shadowColor: t.haloShadow,
          },
          label: {
            show: true,
            position: 'top',
            distance: 7,
            fontSize: 11.5,
            fontWeight: 700,
            color: t.textPrimary,
            formatter: (p: { data?: unknown }) =>
              ((p.data as { raw?: { branch_name?: string } })?.raw?.branch_name) || '',
          },
          data: selectedPts.map((pt) => ({
            value: [pt.x, pt.y],
            raw: pt,
            itemStyle: {
              color: getSemanticColor(pt.y),
              borderColor: t.textPrimary,
              borderWidth: 2.5,
              shadowBlur: 10,
              shadowColor: t.haloShadow,
            },
          })),
          markArea:
            regX !== undefined && regY !== undefined
              ? {
                  silent: true,
                  data: [
                    [
                      {
                        xAxis: regX,
                        yAxis: regY,
                        itemStyle: {
                          color: t.statusCriticalSoft,
                        },
                        label: {
                          show: true,
                          position: 'insideTopRight',
                          formatter: 'Yüksek Yük · Yüksek Risk',
                          color: t.statusCriticalLabel,
                          fontSize: 10,
                          padding: 6,
                        },
                      },
                      { xAxis: axisMaxX, yAxis: axisMaxY },
                    ],
                    [
                      {
                        xAxis: axisMinX,
                        yAxis: 0,
                        itemStyle: {
                          color: t.statusNormalSoft,
                        },
                        label: {
                          show: true,
                          position: 'insideBottomLeft',
                          formatter: 'Rol Model Bölgesi',
                          color: t.statusNormalLabel,
                          fontSize: 10,
                          padding: 6,
                        },
                      },
                      { xAxis: regX, yAxis: regY },
                    ],
                  ],
                }
              : undefined,
          markLine:
            regX !== undefined && regY !== undefined
              ? {
                  symbol: 'none',
                  silent: true,
                  lineStyle: {
                    type: 'dotted',
                    color: t.refLine,
                    width: 1.2,
                  },
                  label: { fontSize: 10, color: t.textMuted },
                  data: [
                    { xAxis: regX, label: { formatter: 'Bölge Ort.' } },
                    { yAxis: regY, label: { formatter: `Ort. %${regY}` } },
                  ],
                }
              : undefined,
        },
        {
          name: 'Diğer Şubeler',
          type: 'scatter',
          z: 4,
          symbolSize: 12,
          cursor: 'pointer',
          itemStyle: {
            color: t.statusNormal,
            opacity: 0.85,
            borderColor: t.surface,
            borderWidth: 1.5,
          },
          label: {
            show: true,
            position: 'top',
            distance: 5,
            fontSize: 10.5,
            color: t.textMuted,
            formatter: (p: { data?: unknown }) => {
              const raw = (p.data as { raw?: { branch_id?: number; branch_name?: string } })?.raw
              if (!raw?.branch_id || !labeledPeerIds.has(raw.branch_id)) return ''
              return raw.branch_name || ''
            },
          },
          labelLayout: { hideOverlap: true },
          data: peerPts.map((pt) => ({
            value: [pt.x, pt.y],
            raw: pt,
            itemStyle: {
              color: getSemanticColor(pt.y),
              opacity: 0.85,
              borderColor: t.surface,
              borderWidth: 1.5,
            },
          })),
        },
        {
          name: `Eğilim (r=${activeReg.r.toFixed(2)}, R²=${activeReg.r_squared.toFixed(2)})`,
          type: 'line',
          symbol: 'none',
          lineStyle: { color: trendLineColor, width: 1.5, type: 'dashed' },
          itemStyle: { color: trendLineColor },
          data: activeReg.line_points,
        },
      ],
    }
  }, [activePoints, activeReg, cross, selectedBranchName, categoryLabel, theme])

  return (
    <EChartBox
      option={option}
      height={height}
      onChartClick={(params: unknown) => {
        const p = params as { data?: { raw?: { branch_id?: number } } }
        if (p?.data?.raw?.branch_id && onSelectBranch) {
          onSelectBranch(p.data.raw.branch_id)
        }
      }}
    />
  )
}
