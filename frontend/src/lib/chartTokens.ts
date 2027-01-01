/**
 * Reads centralized chart, map, and semantic visualization tokens from `src/styles/theme.css`.
 * Keeping every canvas/WebGL/SVG component wired to CSS custom properties guarantees
 * 100% color parity across Light and Dark modes without hardcoded hex duplication.
 */
export interface ChartTokens {
  statusCritical: string;
  statusCriticalSoft: string;
  statusCriticalLabel: string;
  statusWarning: string;
  statusNormal: string;
  statusNormalSoft: string;
  statusNormalLabel: string;
  statusPositiveBar: string;
  statusOtherBar: string;

  statusTextCritical: string;
  statusTextWarning: string;
  statusTextNormal: string;

  simTarget: string;
  simTargetText: string;
  simWarn: string;
  simMiss: string;
  simBaseline: string;

  platformYemeksepeti: string;
  platformTrendyol: string;
  platformMigros: string;

  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  axisLine: string;
  splitLine: string;
  refLine: string;
  surface: string;
  surfaceElevated: string;
  surfacePill: string;
  border: string;
  borderStrong: string;
  onSolid: string;
  hoverBand: string;
  tooltipShadow: string;
  markerShadow: string;
  haloShadow: string;
  radarBand: string;
  radarFill: string;
  radarRegion: string;
  tourOverlay: string;
  resizerHandle: string;
}

export function readCssVar(name: string): string {
  if (typeof window === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function getChartTokens(): ChartTokens {
  return {
    statusCritical: readCssVar("--chart-status-critical"),
    statusCriticalSoft: readCssVar("--chart-status-critical-soft"),
    statusCriticalLabel: readCssVar("--chart-status-critical-label"),
    statusWarning: readCssVar("--chart-status-warning"),
    statusNormal: readCssVar("--chart-status-normal"),
    statusNormalSoft: readCssVar("--chart-status-normal-soft"),
    statusNormalLabel: readCssVar("--chart-status-normal-label"),
    statusPositiveBar: readCssVar("--chart-status-positive-bar"),
    statusOtherBar: readCssVar("--chart-status-other-bar"),

    statusTextCritical: readCssVar("--color-text-error-primary"),
    statusTextWarning: readCssVar("--color-text-warning-primary"),
    statusTextNormal: readCssVar("--color-text-success-primary"),

    simTarget: readCssVar("--chart-sim-target"),
    simTargetText: readCssVar("--chart-sim-target-text"),
    simWarn: readCssVar("--chart-sim-warn"),
    simMiss: readCssVar("--chart-sim-miss"),
    simBaseline: readCssVar("--chart-sim-baseline"),

    platformYemeksepeti: readCssVar("--chart-platform-yemeksepeti"),
    platformTrendyol: readCssVar("--chart-platform-trendyol"),
    platformMigros: readCssVar("--chart-platform-migros"),

    textPrimary: readCssVar("--chart-text-primary"),
    textSecondary: readCssVar("--chart-text-secondary"),
    textMuted: readCssVar("--chart-text-muted"),
    axisLine: readCssVar("--chart-axis-line"),
    splitLine: readCssVar("--chart-split-line"),
    refLine: readCssVar("--chart-ref-line"),
    surface: readCssVar("--chart-surface"),
    surfaceElevated: readCssVar("--chart-surface-elevated"),
    surfacePill: readCssVar("--chart-surface-pill"),
    border: readCssVar("--chart-border"),
    borderStrong: readCssVar("--chart-border-strong"),
    onSolid: readCssVar("--chart-on-solid"),
    hoverBand: readCssVar("--chart-hover-band"),
    tooltipShadow: readCssVar("--chart-tooltip-shadow"),
    markerShadow: readCssVar("--chart-marker-shadow"),
    haloShadow: readCssVar("--chart-halo-shadow"),
    radarBand: readCssVar("--chart-radar-band"),
    radarFill: readCssVar("--chart-radar-fill"),
    radarRegion: readCssVar("--chart-radar-region"),
    tourOverlay: readCssVar("--color-tour-overlay"),
    resizerHandle: readCssVar("--color-resizer-handle"),
  };
}

export function getStatusColor(
  status: "anomaly" | "chronic_region" | "normal",
  tokens: ChartTokens,
): string {
  if (status === "anomaly") return tokens.statusCritical;
  if (status === "chronic_region") return tokens.statusWarning;
  return tokens.statusNormal;
}

export function getStatusTextColor(
  status: "anomaly" | "chronic_region" | "normal",
  tokens: ChartTokens,
): string {
  if (status === "anomaly") return tokens.statusTextCritical;
  if (status === "chronic_region") return tokens.statusTextWarning;
  return tokens.statusTextNormal;
}
