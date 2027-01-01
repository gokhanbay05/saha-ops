import { useEffect, useMemo, useState } from "react";
import { ArrowRight, TrendDown01, TrendUp01 } from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { useBrand } from "@/context/BrandContext";
import type { IssuesOverviewResponse } from "@/types/api";
import { cx } from "@/utils/cx";
import { Badge, BadgeWithIcon } from "@/components/base/badges/badges";
import {
  DashboardSkeleton,
  InfoHelp,
  MetricCard,
  SearchableSelect,
  type SearchableOption,
} from "@/components/domain";
import { BranchMap } from "@/components/charts/BranchMap";
import { Stacked100BarChart } from "@/components/charts/Stacked100BarChart";
import { PlatformTrendChart } from "@/components/charts/PlatformTrendChart";
import { BranchHealthTable, type BranchStatusFilter } from "./BranchHealthTable";

interface IssuesOverviewPageProps {
  selectedCategory: string;
  onChangeCategory: (category: string) => void;
  onOpenBranchDiagnosis: (branchId: number, category: string) => void;
  onOpenProcesses?: () => void;
  readOnly?: boolean;
}

const PLATFORM_OPTIONS: SearchableOption[] = [
  { value: "all", label: "Tüm Kanallar" },
  { value: "yemeksepeti", label: "Yemeksepeti" },
  { value: "trendyol", label: "Trendyol Yemek" },
  { value: "migros", label: "Migros Yemek" },
];

const COMPACT_TAB_LABELS: Record<string, string> = {
  ALL: "Tümü",
  Sicaklik_Tazelik_Paketleme: "Sıcaklık & Paket",
  Siparis_Dogrulugu_Eksik: "Sipariş & Eksik",
  Teslimat_Hizi_Kurye: "Hız & Kurye",
  Urun_Lezzet_Hijyen: "Lezzet & Hijyen",
  Fiyat_Porsiyon_Deger: "Fiyat & Porsiyon",
  Platform_Destek_Iade: "Platform & İade",
};

interface CategoryTabItem {
  key: string;
  label: string;
  ratePct: number;
  anomalyCount: number;
  isChronic: boolean;
}

/**
 * Airy Regional Overview page inspired by minimalist Untitled UI dashboards:
 * open typography, single-row underline category tabs, 3 quiet KPI tiles,
 * open map & comparison split, frameless monthly trend, and clean table.
 */
export function IssuesOverviewPage({
  selectedCategory,
  onChangeCategory,
  onOpenBranchDiagnosis,
  onOpenProcesses,
  readOnly = false,
}: IssuesOverviewPageProps) {
  const { user } = useAuth();
  const { workspace } = useBrand();
  const [platform, setPlatform] = useState("all");
  const [data, setData] = useState<IssuesOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [focusedBranchId, setFocusedBranchId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<BranchStatusFilter>("all");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiRequest<IssuesOverviewResponse>(
      `/api/analytics/issues-overview?category=${encodeURIComponent(selectedCategory)}&platform=${encodeURIComponent(platform)}`,
    )
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Veri yüklenemedi.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCategory, platform]);

  const categoryTabs = useMemo<CategoryTabItem[]>(() => {
    if (!data) return [];
    const items: CategoryTabItem[] = [];
    if (data.all_issues_summary) {
      items.push({
        key: "ALL",
        label: COMPACT_TAB_LABELS.ALL,
        ratePct: data.all_issues_summary.region_avg_pct,
        anomalyCount: data.all_issues_summary.anomaly_count,
        isChronic: false,
      });
    }
    for (const cat of data.categories_summary) {
      items.push({
        key: cat.category,
        label: COMPACT_TAB_LABELS[cat.category] ?? cat.short,
        ratePct: cat.region_avg_pct,
        anomalyCount: cat.anomaly_count,
        isChronic: cat.is_chronic_region,
      });
    }
    return items;
  }, [data]);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="rounded-xl bg-error-primary p-6 text-sm text-error-primary ring-1 ring-error_subtle">
        {error || "Veri alınamadı."}
      </div>
    );
  }

  const { kpis } = data;
  const topAnomaly = kpis.anomaly_branches[0] ?? null;
  const momDelta = kpis.mom_delta_pp;
  const isAllView = selectedCategory === "ALL";
  const branchCount = data.map_branches.length;
  const scopeTitle =
    user?.region_name ||
    (workspace.is_demo_mode ? "Ankara Çankaya" : workspace.brand_name || "Tüm Bölgeler");

  return (
    <div className={cx("space-y-8 transition-opacity duration-150", loading && "opacity-75")}>
      {/* Open Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-display-xs font-semibold tracking-tight text-primary">Bölge Özeti</h1>
          <p className="text-sm text-tertiary">
            {scopeTitle} · {branchCount} aktif şube ·{" "}
            {kpis.total_reviews.toLocaleString("tr-TR")} değerlendirme
          </p>
        </div>

        <SearchableSelect
          size="sm"
          value={platform}
          onChange={setPlatform}
          options={PLATFORM_OPTIONS}
          placeholder="Tüm Kanallar"
          searchPlaceholder="Kanal ara..."
          className="w-44"
          ariaLabel="Platform filtresi"
        />
      </header>

      {/* Clean Single-Row Underline Category Tabs (Zero icon spam, fits comfortably) */}
      <div data-tour="overview-categories" className="border-b border-secondary">
        <div
          role="tablist"
          aria-label="Sorun kategorileri"
          className="-mb-px flex items-center gap-5 overflow-x-auto"
        >
          {categoryTabs.map((tab) => {
            const active = tab.key === selectedCategory;
            const pillCls =
              tab.key === "ALL"
                ? "bg-secondary text-secondary"
                : tab.anomalyCount > 0
                  ? "bg-error-primary text-error-primary"
                  : tab.isChronic
                    ? "bg-warning-primary text-warning-primary"
                    : "bg-success-primary text-success-primary";
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setFocusedBranchId(null);
                  setStatusFilter("all");
                  onChangeCategory(tab.key);
                }}
                className={cx(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 pb-3 text-[13px] whitespace-nowrap transition duration-100 ease-linear",
                  active
                    ? "border-primary font-semibold text-primary"
                    : "border-transparent font-medium text-tertiary hover:border-secondary hover:text-primary",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cx(
                    "rounded-md px-1.5 py-0.5 text-[11px] leading-none font-semibold tabular-nums",
                    pillCls,
                  )}
                >
                  %{tab.ratePct.toFixed(1)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Calm, Minimalist Untitled UI KPI Cards */}
      <section data-tour="overview-kpis" className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <MetricCard
          label={isAllView ? "Genel Şikâyet Oranı" : data.selected_category_label}
          value={kpis.region_avg_pct}
          prefix="%"
          decimals={1}
          badge={
            <Badge color="gray" type="pill-color" size="sm" className="tabular-nums">
              {kpis.selected_neg_count.toLocaleString("tr-TR")} yorum
            </Badge>
          }
          subtitle={`Bölge puan ortalaması ${kpis.avg_rating.toFixed(2)} / 5`}
        />

        <MetricCard
          label="Anomali Şubeler"
          value={kpis.anomaly_branch_count}
          suffix=" şube"
          tone={kpis.anomaly_branch_count > 0 ? "error" : "success"}
          badge={
            topAnomaly ? (
              <Badge color="error" type="pill-color" size="sm" className="tabular-nums">
                {topAnomaly.short_name} %{topAnomaly.rate_pct.toFixed(1)}
              </Badge>
            ) : (
              <Badge color="success" type="pill-color" size="sm">
                Normal bant
              </Badge>
            )
          }
          subtitle={
            topAnomaly
              ? `Bölge ortalamasını +${data.rules.anomaly_delta_pp} puan aşan şubeler`
              : "Eşik üstü ayrışan şube yok"
          }
          onClick={
            kpis.anomaly_branch_count > 0
              ? () => {
                  setStatusFilter("anomaly");
                  document
                    .getElementById("branches-table-card")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }
              : undefined
          }
        />

        <MetricCard
          label="Son Ay Değişimi"
          value={Math.abs(momDelta)}
          prefix={momDelta > 0 ? "+" : momDelta < 0 ? "-" : ""}
          suffix="p"
          decimals={1}
          tone={momDelta > 0.5 ? "error" : momDelta < -0.5 ? "success" : "default"}
          badge={
            <BadgeWithIcon
              iconLeading={momDelta >= 0 ? TrendUp01 : TrendDown01}
              color={momDelta > 0.5 ? "error" : momDelta < -0.5 ? "success" : "gray"}
              type="pill-color"
              size="sm"
            >
              {momDelta > 0.5 ? "Artış" : momDelta < -0.5 ? "İyileşme" : "Yatay"}
            </BadgeWithIcon>
          }
          subtitle={
            !readOnly && onOpenProcesses ? (
              <span className="inline-flex items-center gap-1 font-medium text-secondary">
                <span>{kpis.active_open_cases} aktif aksiyon süreci</span>
                <ArrowRight className="size-3.5" />
              </span>
            ) : (
              <span>{kpis.active_open_cases} aktif aksiyon süreci</span>
            )
          }
          onClick={!readOnly && onOpenProcesses ? onOpenProcesses : undefined}
        />
      </section>

      {/* Open 2-Column Spatial & Comparative Analytics (Zero heavy nested frames) */}
      <section className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        <div data-tour="overview-map" className="space-y-3 xl:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-semibold text-primary">Bölge Haritası</h2>
                <InfoHelp text="Şubelerin seçili sorundaki mekânsal dağılımı. Kırmızı noktalar anomali, kehribar bölge kronik, yeşil normal banttır." />
              </div>
              <p className="text-xs text-tertiary">
                Detaylı şube kartı için haritadaki bir noktaya tıklayın
              </p>
            </div>
          </div>
          <BranchMap
            branches={data.map_branches}
            tableRows={data.table_rows}
            selectedBranchId={focusedBranchId}
            issueLabel={data.selected_category_label}
            height={420}
            onSelectBranch={setFocusedBranchId}
            onOpenDiagnosis={(branchId, catOverride) =>
              onOpenBranchDiagnosis(branchId, catOverride ?? selectedCategory)
            }
          />
        </div>

        <div data-tour="overview-bar" className="space-y-3 xl:col-span-5">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-primary">Şube Oran Kıyaslaması</h2>
              <InfoHelp text="Yorum hacminden bağımsız %100 oransal kıyaslama. Şubeye tıklayarak analiz ekranına geçebilirsiniz." />
            </div>
            <p className="text-xs text-tertiary">
              Kesikli çizgi bölge ortalamasını (%{kpis.region_avg_pct.toFixed(1)}) gösterir
            </p>
          </div>
          <Stacked100BarChart
            rows={data.stacked_100}
            regionAvgPct={kpis.region_avg_pct}
            issueLabel={data.selected_category_label}
            onSelectBranch={(branchId) => onOpenBranchDiagnosis(branchId, selectedCategory)}
          />
        </div>
      </section>

      {/* Frameless Open Monthly Trend Section (Untitled UI `Site traffic` layout) */}
      <section data-tour="overview-trend" className="space-y-4 border-t border-secondary pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-primary">
                Platform Bazında Aylık Trend
              </h2>
              <InfoHelp text="Yemeksepeti, Trendyol Yemek ve Migros Yemek kanallarındaki aylık şikâyet seyri. İçi boş noktalar düşük örneklemli ayları (Wilson %95 GA) gösterir." />
            </div>
            <p className="text-xs text-tertiary">
              {data.selected_category_label} · son {data.platform_time_series.months.length} ay
            </p>
          </div>
        </div>

        <PlatformTrendChart
          months={data.platform_time_series.months}
          platforms={data.platform_time_series.platforms}
          overall={data.platform_time_series.overall}
          height={290}
        />
      </section>

      {/* Clean Untitled UI TableCard */}
      <section data-tour="overview-table" className="pt-2">
        <BranchHealthTable
          rows={data.table_rows}
          categoriesSummary={data.categories_summary}
          selectedCategory={selectedCategory}
          focusedBranchId={focusedBranchId}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          onOpenBranchDiagnosis={(branchId, catOverride) =>
            onOpenBranchDiagnosis(branchId, catOverride ?? selectedCategory)
          }
        />
      </section>
    </div>
  );
}
