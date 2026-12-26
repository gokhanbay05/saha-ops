import { useEffect, useMemo, useRef, useState } from "react";
import type * as echarts from "echarts";
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle,
  ChevronDown,
  ChevronUp,
} from "@untitledui/icons";
import type { Stacked100Row } from "../../types/api";
import { useTheme } from "../../context/ThemeContext";
import { EChartBox } from "./EChartBox";

interface Stacked100BarChartProps {
  rows: Stacked100Row[];
  issueLabel: string;
  regionAvgPct: number;
  height?: number;
  onSelectBranch: (branchId: number) => void;
}

export function Stacked100BarChart({
  rows,
  issueLabel,
  regionAvgPct,
  height = 380,
  onSelectBranch,
}: Stacked100BarChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [showAll, setShowAll] = useState(false);
  const [showBottomFade, setShowBottomFade] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hasMany = rows.length > 8;
  const visible = hasMany && !showAll ? rows.slice(0, 8) : rows;
  const chartHeight = showAll ? Math.max(380, visible.length * 34 + 48) : height;

  useEffect(() => {
    if (!showAll) {
      setShowBottomFade(false);
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    const checkScroll = () => {
      setShowBottomFade(el.scrollTop + el.clientHeight < el.scrollHeight - 6);
    };
    checkScroll();
    const raf = requestAnimationFrame(checkScroll);
    return () => cancelAnimationFrame(raf);
  }, [showAll, visible.length, chartHeight]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowBottomFade(el.scrollTop + el.clientHeight < el.scrollHeight - 6);
  };

  const option = useMemo<echarts.EChartsOption>(() => {
    // Untitled UI neutral palette synced with src/styles/theme.css
    const primaryText = isDark ? "#fafafa" : "#171717";
    const axisText = isDark ? "#a3a3a3" : "#737373";
    const yAxisText = isDark ? "#e5e5e5" : "#171717";
    const splitLine = isDark ? "rgba(255,255,255,0.06)" : "#f5f5f5";
    const tooltipBg = isDark ? "#171717" : "#ffffff";
    const tooltipBorder = isDark ? "rgba(255,255,255,0.12)" : "#e5e5e5";
    const criticalFill = isDark ? "#e5534b" : "#d92d20";
    const warningFill = isDark ? "#e3a02c" : "#dc6803";
    const normalFill = isDark ? "#3db578" : "#079455";
    const otherNegFill = isDark ? "#262626" : "#e5e5e5";
    const cleanFill = isDark ? "rgba(71, 205, 137, 0.24)" : "#bbf7d0";
    const barWidth = visible.length > 8 ? 20 : 23;

    const names = visible.map((r) => `${r.short_name} (${r.total_reviews})`);

    return {
      animation: true,
      animationDuration: 550,
      animationEasing: "cubicOut",
      tooltip: {
        trigger: "axis",
        axisPointer: {
          type: "shadow",
          shadowStyle: { color: isDark ? "rgba(255,255,255,0.03)" : "rgba(10,13,18,0.03)" },
        },
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        borderWidth: 1,
        padding: [10, 12],
        extraCssText: isDark
          ? "border-radius:10px;box-shadow:0 12px 28px -8px rgba(0,0,0,0.65);"
          : "border-radius:10px;box-shadow:0 10px 24px -8px rgba(10,13,18,0.14);",
        textStyle: { color: primaryText, fontSize: 12 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [];
          if (!list.length) return "";
          const idx = list[0].dataIndex as number;
          const row = visible[idx];
          if (!row) return "";
          const dotColor =
            row.status === "anomaly"
              ? criticalFill
              : row.status === "chronic_region"
                ? warningFill
                : normalFill;
          return `
            <div style="min-width:225px;font-variant-numeric:tabular-nums;">
              <div style="font-weight:700;margin-bottom:7px;font-size:12.5px;">${row.short_name} · ${row.total_reviews.toLocaleString("tr-TR")} yorum</div>
              <div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:4px;">
                <span style="color:${dotColor};font-weight:600;">● ${issueLabel}</span>
                <strong>%${row.selected_pct.toFixed(1)} · ${row.selected_count.toLocaleString("tr-TR")} / ${row.total_reviews.toLocaleString("tr-TR")} yorum</strong>
              </div>
              <div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:4px;color:${axisText};">
                <span>● Diğer Şikâyetler</span>
                <span>%${row.other_neg_pct.toFixed(1)} (${row.other_neg_count.toLocaleString("tr-TR")})</span>
              </div>
              <div style="display:flex;justify-content:space-between;gap:12px;">
                <span style="color:${isDark ? "#47cd89" : "#079455"};">● Olumlu Yorumlar</span>
                <span>%${row.clean_pct.toFixed(1)} (${row.clean_count.toLocaleString("tr-TR")})</span>
              </div>
            </div>
          `;
        },
      },
      legend: { show: false },
      grid: { top: 34, left: 134, right: 16, bottom: 24 },
      xAxis: {
        type: "value",
        min: 0,
        max: 100,
        interval: 20,
        axisLabel: { color: axisText, fontSize: 11, formatter: "%{value}" },
        splitLine: { lineStyle: { color: splitLine } },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: names,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: yAxisText, fontSize: 11.5, fontWeight: 500 },
      },
      series: [
        {
          name: issueLabel,
          type: "bar",
          stack: "total",
          barWidth,
          data: visible.map((r) => ({
            value: r.selected_pct,
            selectedCount: r.selected_count,
            branchId: r.branch_id,
            itemStyle: {
              color:
                r.status === "anomaly"
                  ? criticalFill
                  : r.status === "chronic_region"
                    ? warningFill
                    : normalFill,
              borderRadius: [5, 0, 0, 5],
            },
          })),
          label: {
            show: true,
            position: "inside",
            color: "#ffffff",
            fontWeight: 600,
            fontSize: 10.5,
            formatter: (p: { value?: unknown; data?: unknown }) => {
              const pct = Number(p.value);
              const count = (p.data as { selectedCount?: number } | undefined)?.selectedCount;
              // Show both percentage and count when bar width comfortably fits the full label
              if (pct >= 22 && count !== undefined) {
                return `%${pct.toFixed(1)} (${count})`;
              }
              if (pct >= 12) return `%${pct.toFixed(1)}`;
              return "";
            },
          },
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: {
              type: "dashed",
              color: primaryText,
              width: 1.4,
            },
            label: {
              formatter: `Bölge Ort. %${regionAvgPct.toFixed(1)}`,
              position: "start",
              distance: 6,
              color: primaryText,
              backgroundColor: isDark ? "#171717" : "#ffffff",
              borderColor: isDark ? "#404040" : "#d4d4d4",
              borderWidth: 1,
              padding: [3, 7],
              borderRadius: 6,
              fontSize: 10.5,
              fontWeight: 600,
            },
            data: [{ xAxis: regionAvgPct }],
          },
        },
        {
          name: "Diğer Şikâyetler",
          type: "bar",
          stack: "total",
          barWidth,
          itemStyle: { color: otherNegFill },
          data: visible.map((r) => ({ value: r.other_neg_pct, branchId: r.branch_id })),
        },
        {
          name: "Olumlu Yorumlar",
          type: "bar",
          stack: "total",
          barWidth,
          itemStyle: { color: cleanFill, borderRadius: [0, 5, 5, 0] },
          data: visible.map((r) => ({ value: r.clean_pct, branchId: r.branch_id })),
        },
      ],
    };
  }, [visible, issueLabel, regionAvgPct, isDark]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-tertiary">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <AlertOctagon className="size-3.5 shrink-0 text-fg-error-primary" />
            Anomali
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="size-3.5 shrink-0 text-fg-warning-primary" />
            Kronik
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle className="size-3.5 shrink-0 text-fg-success-primary" />
            Normal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-neutral-200 dark:bg-neutral-800" />
            Diğer Şikâyetler
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-green-200 dark:bg-green-500/25" />
            Olumlu
          </span>
        </div>

        {hasMany && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-primary transition duration-100 hover:text-secondary"
          >
            {showAll ? (
              <>
                İlk 8 şube
                <ChevronUp className="size-3.5" />
              </>
            ) : (
              <>
                Tüm {rows.length} şube
                <ChevronDown className="size-3.5" />
              </>
            )}
          </button>
        )}
      </div>

      <div
        ref={scrollRef}
        onScroll={showAll ? handleScroll : undefined}
        className={
          showAll
            ? "visible-thin-scrollbar relative h-[410px] overflow-y-auto"
            : "relative h-[410px] overflow-hidden"
        }
      >
        <EChartBox
          option={option}
          height={chartHeight}
          onChartClick={(params: unknown) => {
            const p = params as { data?: { branchId?: number } };
            if (p?.data?.branchId) {
              onSelectBranch(p.data.branchId);
            }
          }}
        />
        {showAll && (
          <div
            aria-hidden="true"
            className={`pointer-events-none sticky bottom-0 left-0 right-0 -mt-9 h-9 bg-gradient-to-t from-white via-white/85 to-transparent transition-opacity duration-150 dark:from-[#0a0a0a] dark:via-[#0a0a0a]/85 ${
              showBottomFade ? "opacity-100" : "opacity-0"
            }`}
          />
        )}
      </div>
    </div>
  );
}
