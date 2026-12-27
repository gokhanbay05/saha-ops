import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { TrendDown01 } from "@untitledui/icons";
import { useTheme } from "@/context/ThemeContext";
import type { AiActionStep, SimulationRunResponse } from "@/types/api";
import { cx } from "@/utils/cx";
import { Badge } from "@/components/base/badges/badges";
import { EChartBox } from "@/components/charts/EChartBox";
import { InfoHelp } from "@/components/domain";

export interface DerivedImpactParams {
  delta_staff: number;
  delta_prep_minutes: number;
  checklist_adoption_pct: number;
}

/**
 * Derives operational simulation inputs purely from the manager's selected AI action steps
 * (no manual sliders). Uses Gemini's structured step impact fields when present, or infers
 * conservative step weights for older cached recommendations.
 */
export function deriveImpactFromSteps(steps: AiActionStep[]): DerivedImpactParams {
  if (steps.length === 0) {
    return { delta_staff: 0, delta_prep_minutes: 0, checklist_adoption_pct: 0 };
  }

  let staff = 0;
  let prep = 0;
  let processSum = 0;

  for (const step of steps) {
    const hasStructured =
      typeof step.staff_delta === "number" ||
      typeof step.prep_delta_min === "number" ||
      typeof step.process_weight === "number";

    if (hasStructured) {
      staff += Math.max(0, Math.min(4, Math.round(step.staff_delta ?? 0)));
      prep += Math.max(-3.0, Math.min(0, Number(step.prep_delta_min ?? 0)));
      processSum += Math.max(0, Math.min(0.5, Number(step.process_weight ?? 0.2)));
    } else {
      const text = `${step.step_title} ${step.detail}`.toLocaleLowerCase("tr-TR");
      if (/(vardiya|personel|eleman|destek ekip|kadro)/.test(text) && !/(bütçe|almadan|yeni personel yok)/.test(text)) {
        staff += 1;
      }
      if (/(hazırlık|süre|fritöz|hat|akış|hız|kds|ekran)/.test(text)) {
        prep -= 0.75;
      }
      processSum += 0.28;
    }
  }

  return {
    delta_staff: Math.min(6, staff),
    delta_prep_minutes: Math.max(-5.0, Math.round(prep * 2) / 2),
    checklist_adoption_pct: Math.min(100, Math.round(processSum * 100)),
  };
}

interface AiImpactPreviewCardProps {
  result: SimulationRunResponse | null;
  loading: boolean;
  hasRecommendation: boolean;
  selectedCount: number;
  totalSteps: number;
  baselineRatePct: number;
}

/**
 * Plain-Turkish live outcome forecast driven directly by checked AI action steps.
 * Zero sliders and zero statistical jargon — speaks in everyday manager metrics.
 */
export function AiImpactPreviewCard({
  result,
  loading,
  hasRecommendation,
  selectedCount,
  totalSteps,
  baselineRatePct,
}: AiImpactPreviewCardProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const chartOption = useMemo<EChartsOption>(() => {
    const bins = result?.histogram ?? [];
    const axisText = isDark ? "#a1a1aa" : "#71717a";
    const splitLine = isDark ? "rgba(255,255,255,0.06)" : "rgba(10,13,18,0.06)";
    const okColor = isDark ? "#34d399" : "#10b981";
    const missColor = isDark ? "#52525b" : "#d4d4d8";

    return {
      animationDuration: 260,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "none" },
        backgroundColor: isDark ? "#18181b" : "#ffffff",
        borderColor: isDark ? "#27272a" : "#e4e4e7",
        borderWidth: 1,
        textStyle: { color: isDark ? "#fafafa" : "#18181b", fontSize: 12 },
        formatter: (params: unknown) => {
          const item = Array.isArray(params) ? params[0] : null;
          const idx = typeof item?.dataIndex === "number" ? item.dataIndex : -1;
          const bin = bins[idx];
          if (!bin) return "";
          const badge = bin.meets_target
            ? `<span style="color:${okColor};font-weight:600;">Hedef tutuyor</span>`
            : `<span style="color:${axisText};">Hedef üstü</span>`;
          return `<div style="font-variant-numeric:tabular-nums;">
            <div style="font-weight:600;margin-bottom:4px;">Olası Oran: ${bin.bin_label}</div>
            <div>Gerçekleşme olasılığı: <strong>%${bin.pct.toFixed(1)}</strong></div>
            <div style="margin-top:2px;">${badge}</div>
          </div>`;
        },
      },
      grid: { top: 10, right: 8, bottom: 24, left: 32 },
      xAxis: {
        type: "category",
        data: bins.map((b) => `%${Math.round(b.bin_center)}`),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: axisText, fontSize: 10.5, interval: 1 },
      },
      yAxis: {
        type: "value",
        splitNumber: 2,
        axisLabel: { color: axisText, fontSize: 10, formatter: "%{value}" },
        splitLine: { lineStyle: { color: splitLine } },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 24,
          data: bins.map((b) => ({
            value: b.pct,
            itemStyle: {
              color: b.meets_target ? okColor : missColor,
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
      ],
    };
  }, [result, isDark]);

  if (!hasRecommendation) {
    return (
      <section className="rounded-xl bg-primary p-5 shadow-xs ring-1 ring-secondary">
        <div className="flex items-center gap-2">
          <TrendDown01 className="size-4 text-fg-secondary" />
          <h2 className="text-sm font-semibold text-primary">Tahmini Etki</h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-tertiary">
          Sol taraftan AI önerisi ürettiğinizde, seçtiğiniz adımların şikâyet oranını ne kadar
          düşüreceği ve hedefi tutturma ihtimali burada otomatik hesaplanır.
        </p>
      </section>
    );
  }

  if (selectedCount === 0) {
    return (
      <section className="rounded-xl bg-primary p-5 shadow-xs ring-1 ring-secondary">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendDown01 className="size-4 text-fg-secondary" />
            <h2 className="text-sm font-semibold text-primary">Tahmini Etki</h2>
          </div>
          <Badge size="sm" type="modern" color="gray">
            0/{totalSteps} adım seçili
          </Badge>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-tertiary">
          Tahmini sonucu görmek için soldaki önerilerden en az bir adım seçin.
        </p>
      </section>
    );
  }

  const cal = result?.calibration_summary;
  const hitProb = result?.target_hit_prob_pct ?? 0;
  const hitTone =
    hitProb >= 65
      ? "text-emerald-600 dark:text-emerald-400"
      : hitProb >= 40
        ? "text-amber-600 dark:text-amber-400"
        : "text-rose-600 dark:text-rose-400";

  return (
    <section
      className={cx(
        "rounded-xl bg-primary p-5 shadow-xs ring-1 ring-secondary transition-opacity duration-150",
        loading && "opacity-75",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <TrendDown01 className="size-4 text-fg-secondary" />
          <h2 className="text-sm font-semibold text-primary">Seçili Adımların Tahmini Etkisi</h2>
          <InfoHelp text="Bölgedeki şubelerin geçmiş verileri ve daha önce tamamlanan aksiyonların gerçek sonuçlarına göre, seçtiğiniz adımların şikâyet oranında yaratacağı olası düşüşü hesaplar." />
        </div>
        <Badge size="sm" type="modern" color="gray" className="tabular-nums">
          {selectedCount}/{totalSteps} adım seçili
        </Badge>
      </div>

      {result ? (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg bg-secondary_subtle p-3 ring-1 ring-secondary">
              <div className="text-[11px] font-medium text-tertiary">Beklenen Oran</div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-lg font-semibold text-primary">
                  %{result.expected_rate_pct.toFixed(1)}
                </span>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {result.expected_delta_pp > 0 ? "+" : ""}
                  {result.expected_delta_pp.toFixed(1)}p
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-tertiary tabular-nums">
                İyimser %{result.p10_rate_pct.toFixed(0)} · Temkinli %{result.p90_rate_pct.toFixed(0)}
              </div>
            </div>

            <div className="rounded-lg bg-secondary_subtle p-3 ring-1 ring-secondary">
              <div className="text-[11px] font-medium text-tertiary">Hedef İhtimali</div>
              <div className={cx("mt-1 text-lg font-semibold tabular-nums", hitTone)}>
                %{hitProb.toFixed(0)}
              </div>
              <div className="mt-0.5 text-[11px] text-tertiary tabular-nums">
                Mevcut %{baselineRatePct.toFixed(1)} → Hedef ≤ %{result.inputs.target_rate_pct.toFixed(0)}
              </div>
            </div>

            <div className="rounded-lg bg-secondary_subtle p-3 ring-1 ring-secondary">
              <div className="text-[11px] font-medium text-tertiary">Tahmin Güveni</div>
              <div className="mt-1 text-lg font-semibold text-primary tabular-nums">
                %{result.confidence_score_pct.toFixed(0)}
              </div>
              <div className="mt-0.5 text-[11px] text-tertiary tabular-nums">
                {cal && cal.sample_count > 0
                  ? `${cal.sample_count} geçmiş aksiyon · %${cal.success_rate_pct?.toFixed(0) ?? "—"} başarı`
                  : "İlk ölçümle öğrenir"}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-tertiary">
              <span>Olası Sonuç Dağılımı</span>
              <span className="inline-flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  Hedef tutuyor
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                  Hedef üstü
                </span>
              </span>
            </div>
            <EChartBox option={chartOption} height={135} />
          </div>
        </div>
      ) : (
        <div className="mt-4 h-[190px] animate-pulse rounded-lg bg-secondary_subtle" />
      )}
    </section>
  );
}
