import { useTheme } from '../../context/ThemeContext'

interface SparklineProps {
  values: number[]
  isAlert?: boolean
}

export function Sparkline({ values, isAlert = false }: SparklineProps) {
  const { theme } = useTheme()
  if (!values || values.length < 2) {
    return <span className="text-xs text-slate-400 dark:text-zinc-500">—</span>
  }
  const width = 92
  const height = 26
  const pad = 3
  const min = Math.min(...values, 0)
  const max = Math.max(...values, 10)
  const span = Math.max(max - min, 1)

  const coords = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2)
    const y = height - pad - ((v - min) / span) * (height - pad * 2)
    return { x, y }
  })

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const last = coords[coords.length - 1]
  const stroke = isAlert ? '#ef4444' : theme === 'dark' ? '#38bdf8' : '#0a4c75'

  return (
    <svg width={width} height={height} className="overflow-visible">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePoints}
      />
      <circle cx={last.x} cy={last.y} r="2.6" fill={stroke} />
    </svg>
  )
}
