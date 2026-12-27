import { useMemo } from "react";
import {
  Building02,
  Building07,
  ChevronRight,
  ClockRewind,
} from "@untitledui/icons";
import type { BranchDiagnosisResponse } from "@/types/api";
import { cx } from "@/utils/cx";
import {
  InfoHelp,
  MetricCard,
  SearchableSelect,
  type SearchableOption,
} from "@/components/domain";
import { BranchRadarChart } from "@/components/charts/BranchRadarChart";
import { PlatformTrendChart } from "@/components/charts/PlatformTrendChart";
import { CrossScatterChart } from "@/components/charts/CrossScatterChart";

interface BranchAnalyticsTabProps {
  data: BranchDiagnosisResponse;
  isOverview: boolean;
  xMetric: string;
  onChangeXMetric: (metric: string) => void;
  onChangeBranch: (branchId: number) => void;
  onChangeCategory: (category: string) => void;
  onFilterBySubIssue: (subIssue: string) => void;
  onFilterByProduct: (product: string) => void;
}

const PILLAR_ICONS = {
  consensus: Building07,
  distinctiveness: Building02,
  consistency: ClockRewind,
} as const;

/** Clickable ranked monochrome bar list for Sub-Issues and Products. */
function RankBarList({
  title,
  items,
  barClassName,
  onSelect,
}: {
  title: string;
  items: { key: string; label: string; count: number }[];
  barClassName: string;
  onSelect: (key: string) => void;
}) {
  const maxC = items[0]?.count || 1;
  return (
    <div>
      <h4 className="mb-3 text-xs font-semibold text-tertiary">{title}</h4>
      <div className="space-y-1.5">
        {items.slice(0, 5).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect(item.key)}
            className="group w-full cursor-pointer rounded-lg px-2 py-1.5 text-left transition duration-100 ease-linear hover:bg-primary_hover"
          >
            <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="truncate font-medium text-primary">{item.label}</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-primary">
                {item.count}
                <ChevronRight className="size-3.5 text-fg-quaternary opacity-0 transition duration-100 group-hover:translate-x-0.5 group-hover:opacity-100" />
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-tertiary">
              <div
                className={cx("h-full rounded-full transition-all", barClassName)}
                style={{ width: `${Math.max(10, (item.count / maxC) * 100)}%` }}
              />
            </div>
          </button>
        ))}
        {items.length === 0 && <div className="text-xs text-quaternary">Veri bulunmuyor</div>}
      </div>
    </div>
  );
}

/**
 * Airy Tab 1 of Branch Analysis: frameless charts breathing directly on the white/obsidian canvas,
 * subtle hairline dividers, and pure monochrome neutral breakdown bars.
 */
export function BranchAnalyticsTab({
  data,
  isOverview,
  xMetric,
  onChangeXMetric,
  onChangeBranch,
  onChangeCategory,
  onFilterBySubIssue,
  onFilterByProduct,
}: BranchAnalyticsTabProps) {
  const { diagnosis, operational_telemetry: tel } = data;

  const xMetricOptions = useMemo<SearchableOption[]>(
    () =>
      data.cross_analysis.available_metrics.map((m) => ({
        value: m.key,
        label: m.label,
        hint: m.unit || undefined,
      })),
    [data.cross_analysis.available_metrics],
  );

  const opsDiffPct =
    tel.region_avg.orders_per_staff > 0
      ? Math.round(
          ((tel.branch.orders_per_staff - tel.region_avg.orders_per_staff) /
            tel.region_avg.orders_per_staff) *
            100,
        )
      : 0;

  const breakdownGrid = (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
      <RankBarList
        title="En Sık Alt-Sorunlar"
        items={data.top_sub_issues.map((s) => ({
          key: s.sub_issue,
          label: s.label,
          count: s.count,
        }))}
        barClassName="bg-neutral-600 dark:bg-neutral-400"
        onSelect={onFilterBySubIssue}
      />
      <RankBarList
        title="En Çok Geçen Ürünler"
        items={data.top_products.map((p) => ({
          key: p.product,
          label: p.product,
          count: p.count,
        }))}
        barClassName="bg-neutral-400 dark:bg-neutral-500"
        onSelect={onFilterByProduct}
      />
    </div>
  );

  return (
    <div className="space-y-9">
      {isOverview ? (
        <div className="grid grid-cols-1 gap-10 xl:grid-cols-12">
          <section className="space-y-5 xl:col-span-6">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-semibold text-primary">6 Kategori Dağılımı</h2>
                <InfoHelp text="Şubenin 6 operasyonel kategoride bölge ortalamasına göre karşılaştırmalı şikâyet profili." />
              </div>
              <p className="mt-0.5 text-xs text-tertiary">
                İncelemek istediğiniz kategoriye tıklayarak kök neden ve AI analizine geçin
              </p>
            </div>

            <BranchRadarChart
              branchName={data.branch.short_name}
              categories={data.branch_categories}
              height={235}
            />

            <div className="space-y-1.5 border-t border-secondary pt-4">
              {data.branch_categories.map((c) => {
                const isAnom = c.status === "anomaly";
                const isChronic = c.status === "chronic_region" || c.status === "chronic";
                const dotCls = isAnom
                  ? "bg-error-solid"
                  : isChronic
                    ? "bg-warning-solid"
                    : "bg-success-solid";
                const barColor = isAnom
                  ? "bg-error-solid"
                  : isChronic
                    ? "bg-warning-solid"
                    : "bg-neutral-500 dark:bg-neutral-400";
                const rateColor = isAnom
                  ? "text-error-primary"
                  : isChronic
                    ? "text-warning-primary"
                    : "text-primary";

                return (
                  <button
                    key={c.category}
                    type="button"
                    onClick={() => onChangeCategory(c.category)}
                    className="group block w-full cursor-pointer rounded-lg px-2.5 py-2 text-left transition duration-100 ease-linear hover:bg-primary_hover"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="flex min-w-0 items-center gap-2 font-medium text-primary">
                        <span className={cx("size-2 shrink-0 rounded-full", dotCls)} />
                        <span className="truncate">{c.label}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5">
                        <strong className={rateColor}>%{c.rate_pct.toFixed(1)}</strong>
                        <span className="text-quaternary">({c.neg_count})</span>
                        <span className="text-tertiary">
                          {c.delta_pp >= 0 ? "+" : ""}
                          {c.delta_pp.toFixed(1)}p
                        </span>
                        <ChevronRight className="size-3.5 text-fg-quaternary opacity-0 transition duration-100 group-hover:translate-x-0.5 group-hover:opacity-100" />
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-tertiary">
                      <div
                        className={cx("h-full rounded-full transition-all", barColor)}
                        style={{ width: `${Math.min(100, c.rate_pct)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="space-y-8 xl:col-span-6">
            <section className="space-y-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-semibold text-primary">Platform Bazında Seyir</h2>
                <InfoHelp text="Şikâyet oranının platformlara göre aylık değişimi. İçi boş nokta ve kesikli çizgiler düşük örneklemli ayları gösterir." />
              </div>
              <PlatformTrendChart
                months={data.branch_platform_series.months}
                platforms={data.branch_platform_series.platforms}
                height={235}
              />
            </section>

            <section className="space-y-4 border-t border-secondary pt-6">
              <div>
                <h2 className="text-[15px] font-semibold text-primary">
                  Genel Alt-Sorunlar & Ürünler
                </h2>
                <p className="mt-0.5 text-xs text-tertiary">
                  Bir çubuğa tıklayarak ilgili müşteri yorumlarına doğrudan geçin
                </p>
              </div>
              {breakdownGrid}
            </section>
          </div>
        </div>
      ) : (
        <>
          {/* Minimalist 3-Column Kelley Summary Strip */}
          <div data-tour="branch-kelley-cards" className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {diagnosis.pillars.map((p) => {
              const PillarIcon = PILLAR_ICONS[p.key as keyof typeof PILLAR_ICONS] ?? Building07;
              return (
                <div
                  key={p.key}
                  className={cx(
                    "flex items-start gap-3 rounded-2xl bg-secondary_subtle px-4 py-3.5 ring-1",
                    p.is_alert ? "ring-error_subtle" : "ring-secondary",
                  )}
                >
                  <div
                    className={cx(
                      "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary ring-1",
                      p.is_alert
                        ? "text-fg-error-secondary ring-error_subtle"
                        : "text-fg-secondary ring-secondary",
                    )}
                  >
                    <PillarIcon className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-tertiary">
                      <span className="truncate">{p.question}</span>
                      <InfoHelp text={p.detail} />
                    </div>
                    <div
                      className={cx(
                        "mt-1 truncate text-sm font-semibold",
                        p.is_alert ? "text-error-primary" : "text-primary",
                      )}
                    >
                      {p.level}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Open 2-Column Analytics (No outer cards) */}
          <div data-tour="branch-platform-breakdown" className="grid grid-cols-1 gap-10 xl:grid-cols-12">
            <section className="space-y-3 xl:col-span-7">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-semibold text-primary">Platform Bazında Seyir</h2>
                <InfoHelp text="Şikâyet oranının platformlara göre aylık değişimi. İçi boş nokta ve kesikli çizgiler düşük örneklemli ayları gösterir." />
              </div>
              <PlatformTrendChart
                months={data.branch_platform_series.months}
                platforms={data.branch_platform_series.platforms}
                height={275}
              />
            </section>

            <section className="space-y-5 xl:col-span-5">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-semibold text-primary">
                  Kanal Oranları & Alt Kırılımlar
                </h2>
                <InfoHelp text="Platformlar hacimden bağımsız kıyaslanır. Alt-Sorun veya Ürün çubuklarına tıklayarak yorumları filtreleyin." />
              </div>

              <div className="space-y-3">
                {diagnosis.platform_breakdown.map((p) => (
                  <div key={p.platform}>
                    <div className="mb-1.5 flex justify-between text-xs tabular-nums">
                      <span className="font-medium text-primary">{p.label}</span>
                      <span className="text-tertiary">
                        <strong className="font-semibold text-primary">
                          %{p.rate_pct.toFixed(1)}
                        </strong>{" "}
                        ({p.neg_count}/{p.total})
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-tertiary">
                      <div
                        className="h-full rounded-full bg-neutral-900 transition-all dark:bg-neutral-100"
                        style={{ width: `${Math.min(100, p.rate_pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-secondary pt-5">{breakdownGrid}</div>
            </section>
          </div>
        </>
      )}

      {/* Open Operational Cross-Analysis Section */}
      <section data-tour="branch-cross-ops" className="space-y-6 border-t border-secondary pt-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-primary">
                Operasyon Verileriyle Çapraz Analiz
              </h2>
              <InfoHelp text="Bu şubenin şikâyet oranını diğer şubelerin personel yükü, hazırlık süresi veya sipariş hacmiyle kıyaslar." />
            </div>
            <p className="mt-0.5 text-xs text-tertiary">
              Şikâyet oranlarının vardiya yükü, hazırlık süresi ve hacim ile ilişkisi
            </p>
          </div>

          <SearchableSelect
            size="sm"
            value={xMetric}
            onChange={onChangeXMetric}
            options={xMetricOptions}
            placeholder="Metrik seçin..."
            searchPlaceholder="Metrik ara..."
            className="w-full sm:w-[245px]"
            dropdownMinWidth={260}
            ariaLabel="Çapraz analiz X ekseni metriği"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Personel Yükü"
            value={tel.branch.orders_per_staff}
            decimals={1}
            suffix=" sip./kişi"
            tone={opsDiffPct > 10 ? "error" : "default"}
            subtitle={`Bölge ${tel.region_avg.orders_per_staff} (${opsDiffPct >= 0 ? "+" : ""}${opsDiffPct}%)`}
          />
          <MetricCard
            label="Vardiya Kadrosu"
            value={tel.branch.staff_count}
            suffix=" kişi"
            subtitle={`Bölge ort. ${tel.region_avg.staff_count} kişi`}
          />
          <MetricCard
            label="Günlük Sipariş"
            value={tel.branch.daily_orders}
            subtitle={`Bölge ort. ${tel.region_avg.daily_orders} fiş/gün`}
          />
          <MetricCard
            label="Hazırlık Süresi"
            value={tel.branch.avg_prep_minutes}
            decimals={1}
            suffix=" dk"
            subtitle={`Bölge ort. ${tel.region_avg.avg_prep_minutes} dk`}
          />
        </div>

        <CrossScatterChart
          cross={data.cross_analysis}
          selectedBranchName={data.branch.short_name}
          categoryLabel={data.selected_category_label}
          height={310}
          onSelectBranch={onChangeBranch}
        />

        <div className="rounded-xl bg-secondary_subtle px-4 py-3 text-sm leading-relaxed text-secondary">
          <strong className="font-semibold text-primary">Özet Yorum: </strong>
          {data.cross_analysis.manager_takeaway || data.cross_analysis.regression.interpretation}
        </div>
      </section>
    </div>
  );
}
