import { useMemo } from 'react'
import type * as echarts from 'echarts'
import type { BranchDiagnosisResponse } from '../../types/api'
import { useTheme } from '../../context/ThemeContext'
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
  const isDark = theme === 'dark'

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

    // Untitled UI neutral palette synced with src/styles/theme.css
    const primaryText = isDark ? '#fafafa' : '#171717'
    const axisText = isDark ? '#a3a3a3' : '#737373'
    const axisLine = isDark ? 'rgba(255,255,255,0.08)' : '#e5e5e5'
    const splitLine = isDark ? 'rgba(255,255,255,0.06)' : '#f5f5f5'
    const surfaceBg = isDark ? '#0a0a0a' : '#ffffff'
    const tooltipBg = isDark ? '#171717' : '#ffffff'
    const tooltipBorder = isDark ? 'rgba(255,255,255,0.12)' : '#e5e5e5'
    const criticalColor = isDark ? '#f97066' : '#d92d20'
    const warningColor = isDark ? '#f7b23b' : '#dc6803'
    const normalColor = isDark ? '#47cd89' : '#079455'
    const selectedHalo = isDark ? '#fafafa' : '#171717'
    const trendLineColor = isDark ? '#a3a3a3' : '#171717'

    const getSemanticColor = (y: number) => {
      if (regY === undefined) return normalColor
      if (y >= regY + 5) return criticalColor
      if (y > regY) return warningColor
      return normalColor
    }

    return {
      animation: true,
      animationDuration: 550,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'item',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        padding: [10, 12],
        extraCssText: isDark
          ? 'border-radius:10px;box-shadow:0 12px 28px -8px rgba(0,0,0,0.65);'
          : 'border-radius:10px;box-shadow:0 10px 24px -8px rgba(10,13,18,0.14);',
        textStyle: { color: primaryText, fontSize: 12 },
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
              <div style="font-size:12px;color:${axisText};margin-bottom:3px;">${cross.x_metric_meta.label}: <strong style="color:${primaryText}">${raw.x} ${cross.x_metric_meta.unit}</strong></div>
              <div style="font-size:12px;color:${axisText};">${categoryLabel}: <strong style="color:${rateColor}">%${raw.y.toFixed(1)} (${raw.neg_count}/${raw.review_count})</strong></div>
              <div style="font-size:10.5px;color:${axisText};margin-top:5px;">Bu şubeye geçmek için tıklayın</div>
            </div>
          `
        },
      },
      legend: {
        top: 0,
        right: 8,
        textStyle: { color: axisText, fontSize: 11.5 },
      },
      grid: { top: 52, left: 52, right: 26, bottom: 46 },
      xAxis: {
        type: 'value',
        name: `${cross.x_metric_meta.label} (${cross.x_metric_meta.unit})`,
        nameLocation: 'middle',
        nameGap: 28,
        nameTextStyle: { color: axisText, fontSize: 11.5 },
        min: axisMinX,
        max: axisMaxX,
        interval: step,
        axisLine: { lineStyle: { color: axisLine } },
        axisLabel: { color: axisText, fontSize: 11 },
        splitLine: { lineStyle: { color: splitLine } },
      },
      yAxis: {
        type: 'value',
        name: 'Şikâyet (%)',
        nameGap: 14,
        nameTextStyle: { color: axisText, fontSize: 11.5 },
        min: 0,
        max: axisMaxY,
        interval: 20,
        axisLabel: { color: axisText, fontSize: 11, formatter: '%{value}' },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series: [
        {
          name: selectedBranchName,
          type: 'scatter',
          z: 6,
          symbolSize: 16,
          cursor: 'pointer',
          itemStyle: {
            color: criticalColor,
            opacity: 1,
            borderColor: selectedHalo,
            borderWidth: 2.5,
            shadowBlur: 10,
            shadowColor: isDark ? 'rgba(250,250,250,0.28)' : 'rgba(9,9,11,0.22)',
          },
          label: {
            show: true,
            position: 'top',
            distance: 7,
            fontSize: 11.5,
            fontWeight: 700,
            color: primaryText,
            formatter: (p: { data?: unknown }) =>
              ((p.data as { raw?: { branch_name?: string } })?.raw?.branch_name) || '',
          },
          data: selectedPts.map((pt) => ({
            value: [pt.x, pt.y],
            raw: pt,
            itemStyle: {
              color: getSemanticColor(pt.y),
              borderColor: selectedHalo,
              borderWidth: 2.5,
              shadowBlur: 10,
              shadowColor: isDark ? 'rgba(250,250,250,0.28)' : 'rgba(9,9,11,0.22)',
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
                          color: isDark ? 'rgba(249,112,102,0.07)' : 'rgba(217,45,32,0.04)',
                        },
                        label: {
                          show: true,
                          position: 'insideTopRight',
                          formatter: 'Yüksek Yük · Yüksek Risk',
                          color: isDark ? 'rgba(249,112,102,0.85)' : 'rgba(217,45,32,0.75)',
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
                          color: isDark ? 'rgba(71,205,137,0.06)' : 'rgba(7,148,85,0.04)',
                        },
                        label: {
                          show: true,
                          position: 'insideBottomLeft',
                          formatter: 'Rol Model Bölgesi',
                          color: isDark ? 'rgba(71,205,137,0.85)' : 'rgba(7,148,85,0.75)',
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
                    color: isDark ? 'rgba(255,255,255,0.22)' : '#a4a7ae',
                    width: 1.2,
                  },
                  label: { fontSize: 10, color: axisText },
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
            color: normalColor,
            opacity: 0.85,
            borderColor: surfaceBg,
            borderWidth: 1.5,
          },
          label: {
            show: true,
            position: 'top',
            distance: 5,
            fontSize: 10.5,
            color: axisText,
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
              borderColor: surfaceBg,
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
  }, [activePoints, activeReg, cross, selectedBranchName, categoryLabel, isDark])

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
