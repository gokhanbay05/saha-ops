import { useEffect, useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { ArrowUpRight, CheckCircle, TrendDown01 } from "@untitledui/icons";
import { useTheme } from "@/context/ThemeContext";
import type { CaseSimulationComparison } from "@/types/api";
import { cx } from "@/utils/cx";
import { BadgeWithDot } from "@/components/base/badges/badges";
import type { BadgeColors } from "@/components/base/badges/badge-types";
import { Button } from "@/components/base/buttons/button";
import { EChartBox } from "@/components/charts/EChartBox";
import { AppModal } from "@/components/domain";

interface SimulationComparisonCardProps {
  simulation: CaseSimulationComparison;
  branchName: string;
  categoryLabel: string;
  onRefresh: () => void;
}

const VERDICT_META: Record<string, { label: string; color: BadgeColors }> = {
  exceeded: { label: "Hedef Aşıldı", color: "success" },
  on_target: { label: "Hedef Tuttu", color: "success" },
  partial: { label: "Kısmi İyileşme", color: "warning" },
  missed: { label: "Hedef Kaçtı", color: "error" },
};

const fmtSigned = (v: number, d = 1, s = "") =>
  `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v).toFixed(d)}${s}`;

/**
 * Compact impact summary strip inside ProcessTrackerPage that opens a live,
 * chart-backed Impact Report modal. Model updates happen automatically when the action closes.
 */
export function SimulationComparisonCard({
  simulation,
  branchName,
  categoryLabel,
  onRefresh,
}: SimulationComparisonCardProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [modalOpen, setModalOpen] = useState(false);

  const isPending = simulation.evaluation_status === "pending";
  const liveRate = !isPending ? simulation.actual_rate_pct : simulation.live_preview.rate_pct;
  const sampleN = !isPending ? simulation.actual_sample_n : simulation.live_preview.sample_n;
  const deltaFromBaseline =
    liveRate !== null ? Number((liveRate - simulation.baseline_rate_pct).toFixed(1)) : null;

  // Poll silently while modal is open on an active case so charts animate as live data arrives
  useEffect(() => {
    if (!modalOpen || !isPending) return;
    const id = window.setInterval(onRefresh, 6000);
    return () => window.clearInterval(id);
  }, [modalOpen, isPending, onRefresh]);

  const statusBadge = useMemo<{ label: string; color: BadgeColors }>(() => {
    if (!isPending) {
      return (
        VERDICT_META[simulation.outcome_verdict] ?? {
          label: simulation.verdict_label || "Tamamlandı",
          color: "success",
        }
      );
    }
    if (liveRate !== null && sampleN > 0) {
      if (liveRate <= simulation.target_rate_pct) {
        return { label: "Hedefte · Canlı", color: "success" };
      }
      if (deltaFromBaseline !== null && deltaFromBaseline <= -3) {
        return { label: "İyileşiyor · Canlı", color: "warning" };
      }
      return { label: "Canlı Takipte", color: "brand" };
    }
    return { label: "Takipte", color: "gray" };
  }, [isPending, simulation.outcome_verdict, simulation.verdict_label, simulation.target_rate_pct, liveRate, sampleN, deltaFromBaseline]);

  const comparisonOption = useMemo<EChartsOption>(() => {
    const axisText = isDark ? "#a1a1aa" : "#71717a";
    const splitLine = isDark ? "rgba(255,255,255,0.07)" : "rgba(10,13,18,0.07)";
    const baseColor = isDark ? "#71717a" : "#a1a1aa";
    const predColor = isDark ? "#fafafa" : "#18181b";
    const actualColor =
      liveRate !== null && liveRate <= simulation.target_rate_pct
        ? isDark
          ? "#34d399"
          : "#10b981"
        : isDark
          ? "#fbbf24"
          : "#f59e0b";

    const categories = ["Başlangıç", "Tahmin", isPending ? "Güncel" : "Gerçekleşen"];
    const values = [
      { value: simulation.baseline_rate_pct, itemStyle: { color: baseColor, borderRadius: [6, 6, 0, 0] } },
      { value: simulation.expected_rate_pct, itemStyle: { color: predColor, borderRadius: [6, 6, 0, 0] } },
      { value: liveRate ?? 0, itemStyle: { color: liveRate !== null ? actualColor : splitLine, borderRadius: [6, 6, 0, 0] } },
    ];

    return {
      animationDuration: 320,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "none" },
        backgroundColor: isDark ? "#18181b" : "#ffffff",
        borderColor: isDark ? "#27272a" : "#e4e4e7",
        borderWidth: 1,
        textStyle: { color: isDark ? "#fafafa" : "#18181b", fontSize: 12 },
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : null;
          if (!item) return "";
          const idx = item.dataIndex as number;
          if (idx === 2 && liveRate === null) return "<div>Henüz yeni dönem yorumu gelmedi</div>";
          return `<div style="font-variant-numeric:tabular-nums;">
            <div style="font-weight:600;">${categories[idx]}</div>
            <div style="margin-top:2px;">Şikâyet oranı: <strong>%${Number(item.value).toFixed(1)}</strong></div>
          </div>`;
        },
      },
      grid: { top: 24, right: 16, bottom: 26, left: 40 },
      xAxis: {
        type: "category",
        data: categories,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: axisText, fontSize: 11.5, fontWeight: 500, interval: 0 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: (val) => Math.min(100, Math.max(20, Math.ceil((Math.max(val.max, simulation.baseline_rate_pct) + 10) / 10) * 10)),
        axisLabel: { color: axisText, fontSize: 11, formatter: "%{value}" },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 46,
          data: values,
          label: {
            show: true,
            position: "top",
            color: isDark ? "#e4e4e7" : "#27272a",
            fontWeight: 600,
            fontSize: 11.5,
            formatter: (p: { dataIndex?: number; value?: unknown }) =>
              p.dataIndex === 2 && liveRate === null ? "Bekleniyor" : `%${Number(p.value).toFixed(1)}`,
          },
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: { color: isDark ? "#34d399" : "#10b981", type: "dashed", width: 1.5 },
            label: {
              formatter: `Hedef %${simulation.target_rate_pct.toFixed(0)}`,
              color: isDark ? "#34d399" : "#059669",
              fontSize: 11,
              fontWeight: 600,
              position: "insideEndTop",
            },
            data: [{ yAxis: simulation.target_rate_pct }],
          },
        },
      ],
    };
  }, [isDark, simulation, liveRate, isPending]);

  const trendOption = useMemo<EChartsOption>(() => {
    const series = simulation.monthly_series ?? [];
    const axisText = isDark ? "#a1a1aa" : "#71717a";
    const splitLine = isDark ? "rgba(255,255,255,0.07)" : "rgba(10,13,18,0.07)";
    const lineColor = isDark ? "#e4e4e7" : "#18181b";
    const liveDot = isDark ? "#34d399" : "#10b981";

    return {
      animationDuration: 320,
      tooltip: {
        trigger: "axis",
        backgroundColor: isDark ? "#18181b" : "#ffffff",
        borderColor: isDark ? "#27272a" : "#e4e4e7",
        borderWidth: 1,
        textStyle: { color: isDark ? "#fafafa" : "#18181b", fontSize: 12 },
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : null;
          const idx = typeof item?.dataIndex === "number" ? item.dataIndex : -1;
          const pt = series[idx];
          if (!pt) return "";
          return `<div style="font-variant-numeric:tabular-nums;">
            <div style="font-weight:600;">${pt.label}${pt.is_live ? " · Canlı" : ""}</div>
            <div style="margin-top:2px;">Oran: <strong>%${pt.rate_pct.toFixed(1)}</strong> (${pt.neg_count}/${pt.total} yorum)</div>
          </div>`;
        },
      },
      grid: { top: 20, right: 16, bottom: 26, left: 40 },
      xAxis: {
        type: "category",
        data: series.map((s) => (s.is_live ? `${s.label} •` : s.label)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: axisText, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: (val) => Math.min(100, Math.max(20, Math.ceil((val.max + 10) / 10) * 10)),
        axisLabel: { color: axisText, fontSize: 11, formatter: "%{value}" },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series: [
        {
          type: "line",
          smooth: 0.25,
          symbolSize: 7,
          lineStyle: { color: lineColor, width: 2 },
          data: series.map((s) => ({
            value: s.rate_pct,
            itemStyle: { color: s.is_live ? liveDot : lineColor },
          })),
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: { color: isDark ? "#34d399" : "#10b981", type: "dashed", width: 1.5 },
            label: { show: false },
            data: [{ yAxis: simulation.target_rate_pct }],
          },
        },
      ],
    };
  }, [isDark, simulation.monthly_series, simulation.target_rate_pct]);

  return (
    <>
      {/* Clean single-row summary strip inside Action Case detail */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary_subtle px-4 py-3 ring-1 ring-secondary">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
            <TrendDown01 className="size-4 text-fg-secondary" />
            Etki Takibi
          </span>
          <span className="text-tertiary">
            Tahmin{" "}
            <strong className="font-semibold text-primary">
              %{simulation.expected_rate_pct.toFixed(1)}
            </strong>
          </span>
          <span className="text-tertiary">
            {isPending ? "Güncel" : "Gerçekleşen"}{" "}
            <strong
              className={cx(
                "font-semibold",
                liveRate !== null && liveRate <= simulation.target_rate_pct
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-primary",
              )}
            >
              {liveRate !== null ? `%${liveRate.toFixed(1)}` : "Bekleniyor"}
            </strong>
            {sampleN > 0 && <span className="ml-1 text-quaternary">({sampleN} yorum)</span>}
          </span>
          <BadgeWithDot color={statusBadge.color} type="pill-color" size="sm">
            {statusBadge.label}
          </BadgeWithDot>
        </div>

        <Button
          color="secondary"
          size="xs"
          iconTrailing={ArrowUpRight}
          onPress={() => setModalOpen(true)}
        >
          Etki Raporu
        </Button>
      </div>

      {/* Live Chart-Backed Impact Report Modal */}
      <AppModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Etki Raporu"
        subtitle={`${branchName} · ${categoryLabel}`}
        size="lg"
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-secondary_subtle p-3.5 ring-1 ring-secondary">
              <div className="text-xs font-medium text-tertiary">Başlangıç</div>
              <div className="mt-1 text-xl font-semibold text-primary tabular-nums">
                %{simulation.baseline_rate_pct.toFixed(1)}
              </div>
              <div className="mt-0.5 text-xs text-tertiary tabular-nums">
                Hedef: ≤ %{simulation.target_rate_pct.toFixed(1)}
              </div>
            </div>

            <div className="rounded-xl bg-secondary_subtle p-3.5 ring-1 ring-secondary">
              <div className="text-xs font-medium text-tertiary">Tahmini Sonuç</div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-xl font-semibold text-primary">
                  %{simulation.expected_rate_pct.toFixed(1)}
                </span>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  ({fmtSigned(simulation.expected_delta_pp, 1, "p")})
                </span>
              </div>
              <div className="mt-0.5 text-xs text-tertiary tabular-nums">
                İyimser %{simulation.p10_rate_pct.toFixed(0)} · Temkinli %
                {simulation.p90_rate_pct.toFixed(0)}
              </div>
            </div>

            <div className="rounded-xl bg-secondary_subtle p-3.5 ring-1 ring-secondary">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-tertiary">
                  {isPending ? "Güncel (Canlı)" : "Gerçekleşen"}
                </span>
                <BadgeWithDot color={statusBadge.color} type="pill-color" size="sm">
                  {statusBadge.label}
                </BadgeWithDot>
              </div>
              {liveRate !== null ? (
                <>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span
                      className={cx(
                        "text-xl font-semibold",
                        liveRate <= simulation.target_rate_pct
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-primary",
                      )}
                    >
                      %{liveRate.toFixed(1)}
                    </span>
                    {deltaFromBaseline !== null && (
                      <span className="text-xs font-medium text-tertiary">
                        ({fmtSigned(deltaFromBaseline, 1, "p")})
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-tertiary tabular-nums">
                    {sampleN} yeni yorum üzerinden
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-1 text-base font-semibold text-secondary">Veri bekleniyor</div>
                  <div className="mt-0.5 text-xs text-tertiary">Yeni yorum geldikçe canlı güncellenir</div>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-xl bg-primary p-4 ring-1 ring-secondary">
              <div className="mb-2 text-xs font-semibold text-primary">
                Başlangıç · Tahmin · Gerçekleşen
              </div>
              <EChartBox option={comparisonOption} height={210} />
            </div>

            <div className="rounded-xl bg-primary p-4 ring-1 ring-secondary">
              <div className="mb-2 text-xs font-semibold text-primary">Aylık Seyir</div>
              {simulation.monthly_series && simulation.monthly_series.length > 0 ? (
                <EChartBox option={trendOption} height={210} />
              ) : (
                <div className="flex h-[210px] items-center justify-center text-xs text-tertiary">
                  Aylık trend verisi bulunamadı.
                </div>
              )}
            </div>
          </div>

          <div
            className={cx(
              "flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs",
              !isPending
                ? "bg-success-primary text-success-primary ring-1 ring-utility-green-200 dark:ring-emerald-900/60"
                : "bg-secondary_subtle text-tertiary ring-1 ring-secondary",
            )}
          >
            <CheckCircle className="size-4 shrink-0" />
            <span>
              {!isPending
                ? "Aksiyon tamamlandı — gerçekleşen sonuç otomatik olarak kaydedildi ve gelecek tahminlerin güven skoru güncellendi."
                : "Yeni yorumlar geldikçe bu rapor otomatik yenilenir. Aksiyon kapatıldığında gerçekleşen sonuç gelecek tahminlere otomatik yansıtılır."}
            </span>
          </div>
        </div>
      </AppModal>
    </>
  );
}
