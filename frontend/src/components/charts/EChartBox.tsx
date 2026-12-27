import { useEffect, useRef } from 'react'
import * as echarts from 'echarts'

interface EChartBoxProps {
  option: echarts.EChartsOption
  height?: number
  onChartClick?: (params: unknown) => void
  className?: string
}

export function EChartBox({ option, height = 300, onChartClick, className = '' }: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const instanceRef = useRef<echarts.ECharts | null>(null)
  const clickRef = useRef(onChartClick)
  clickRef.current = onChartClick

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const chart = echarts.init(el)
    instanceRef.current = chart

    const handleClick = (params: unknown) => {
      clickRef.current?.(params)
    }
    chart.on('click', handleClick)

    const ro = new ResizeObserver(() => {
      chart.resize()
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      chart.off('click', handleClick)
      chart.dispose()
      instanceRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!instanceRef.current) return
    const nextOption: echarts.EChartsOption =
      option.tooltip && !Array.isArray(option.tooltip)
        ? {
            ...option,
            tooltip: {
              appendToBody: true,
              confine: true,
              ...option.tooltip,
            },
          }
        : option
    instanceRef.current.setOption(nextOption, { notMerge: true })
  }, [option])

  return <div ref={containerRef} style={{ height }} className={`w-full ${className}`} />
}
