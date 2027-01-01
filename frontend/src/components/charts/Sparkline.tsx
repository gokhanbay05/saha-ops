interface SparklineProps {
  values: number[];
  isAlert?: boolean;
}

export function Sparkline({ values, isAlert = false }: SparklineProps) {
  if (!values || values.length < 2) {
    return <span className="text-xs text-quaternary">—</span>;
  }
  const width = 92;
  const height = 26;
  const pad = 3;
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 10);
  const span = Math.max(max - min, 1);

  const coords = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return { x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const last = coords[coords.length - 1];
  const stroke = isAlert ? "var(--color-text-error-primary)" : "var(--chart-text-primary)";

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
  );
}
