import { useMemo } from "react";
import { ArrowLeft, ArrowUpRight, ClipboardCheck, MarkerPin01, Star01 } from "@untitledui/icons";
import type { BranchDiagnosisResponse } from "@/types/api";
import { cx } from "@/utils/cx";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import {
  MetricCard,
  RootCauseBadge,
  SearchableSelect,
  SeverityBadge,
  type SearchableOption,
} from "@/components/domain";

interface BranchSummaryHeroProps {
  data: BranchDiagnosisResponse;
  category: string;
  onChangeBranch: (branchId: number) => void;
  onChangeCategory: (category: string) => void;
  onBackToIssues: () => void;
  onOpenReviews?: () => void;
  onOpenProcess?: (caseId: number) => void;
}

const COMPACT_TAB_LABELS: Record<string, string> = {
  Sicaklik_Tazelik_Paketleme: "Sıcaklık & Paket",
  Siparis_Dogrulugu_Eksik: "Sipariş & Eksik",
  Teslimat_Hizi_Kurye: "Hız & Kurye",
  Urun_Lezzet_Hijyen: "Lezzet & Hijyen",
  Fiyat_Porsiyon_Deger: "Fiyat & Porsiyon",
  Platform_Destek_Iade: "Platform & İade",
};

function normalizeSeverity(status?: string | null): string {
  if (status === "chronic_region") return "chronic";
  return status || "normal";
}

/**
 * Airy Branch Analysis header: clean branch selector, prominent status & root-cause badges
 * beside branch identity, clickable star/review shortcut, color-coded rate pills on category tabs,
 * and 3 quiet Untitled UI KPI tiles.
 */
export function BranchSummaryHero({
  data,
  category,
  onChangeBranch,
  onChangeCategory,
  onBackToIssues,
  onOpenReviews,
  onOpenProcess,
}: BranchSummaryHeroProps) {
  const isOverview = category === "ALL";
  const { branch, diagnosis, operational_telemetry: tel } = data;
  const openCases = data.branch_open_cases ?? [];
  const activeCase =
    openCases.find((c) => !isOverview && c.category === category) ?? openCases[0] ?? null;

  const branchOptions = useMemo<SearchableOption[]>(
    () =>
      data.branches_list.map((b) => ({
        value: String(b.id),
        label: b.short_name,
        hint: b.name && b.name !== b.short_name ? b.name : undefined,
        badge: typeof b.rate_pct === "number" ? `%${b.rate_pct.toFixed(1)}` : undefined,
      })),
    [data.branches_list],
  );

  const ratePct =
    isOverview && typeof data.all_issues_rate_pct === "number"
      ? data.all_issues_rate_pct
      : diagnosis.rate_pct;

  const heroSeverity = isOverview
    ? data.branch_categories.some((c) => c.status === "anomaly")
      ? "anomaly"
      : data.branch_categories.some((c) => c.status === "chronic_region")
        ? "chronic"
        : "normal"
    : normalizeSeverity(diagnosis.status);

  const isCriticalRate = heroSeverity === "anomaly" || diagnosis.delta_pp >= 4;

  return (
    <div data-tour="branch-hero" className="space-y-6">
      {/* Top Controls: Back + Searchable Branch Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button color="tertiary" size="sm" iconLeading={ArrowLeft} onPress={onBackToIssues}>
            Bölge Özeti
          </Button>

          <SearchableSelect
            size="sm"
            value={String(branch.id)}
            onChange={(val) => {
              const num = Number(val);
              if (!Number.isNaN(num)) onChangeBranch(num);
            }}
            options={branchOptions}
            placeholder="Şube seçin..."
            searchPlaceholder={`Şube ara (${data.branches_list.length} şube)...`}
            className="w-[205px]"
            dropdownMinWidth={260}
            ariaLabel="Şube seçici"
          />
        </div>

        {activeCase && onOpenProcess && (
          <Tooltip
            title={`${activeCase.case_code} · ${activeCase.title}`}
            delay={200}
            placement="bottom end"
          >
            <Button
              color="secondary"
              size="sm"
              iconLeading={ClipboardCheck}
              iconTrailing={ArrowUpRight}
              onPress={() => onOpenProcess(activeCase.id)}
            >
              {openCases.length} aktif aksiyon
            </Button>
          </Tooltip>
        )}
      </div>

      {/* Open Branch Identity Header: Title + Badges aligned cleanly, Address + Clickable Reviews below */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h1 className="text-display-xs font-semibold tracking-tight text-primary">
              {branch.short_name}
            </h1>
            <span className="text-md text-quaternary">/</span>
            <span className="text-md font-medium text-tertiary">
              {data.selected_category_label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge status={heroSeverity} size="md" />
            <RootCauseBadge code={isOverview ? "ALL" : diagnosis.kelley_type} size="md" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-tertiary tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <MarkerPin01 className="size-4 shrink-0 text-fg-quaternary" />
            <span>{branch.address}</span>
          </span>
          <span className="text-quaternary">·</span>
          <button
            type="button"
            onClick={onOpenReviews}
            title="Müşteri yorumlarını incele"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 -mx-1.5 transition duration-100 hover:bg-primary_hover"
          >
            <Star01 className="size-4 shrink-0 fill-current text-fg-warning-secondary" />
            <span className="font-semibold text-primary">{branch.avg_rating.toFixed(2)}</span>
            <span className="text-tertiary underline-offset-2 hover:underline">
              ({branch.total_reviews.toLocaleString("tr-TR")} yorum)
            </span>
          </button>
        </div>
      </div>

      {/* Single-Row Category Underline Tabs with Soft Color-Coded Rate Pills (Zero dots) */}
      <div className="border-b border-secondary">
        <div
          role="tablist"
          aria-label="Şube sorun kategorileri"
          className="-mb-px flex items-center gap-5 overflow-x-auto"
        >
          <button
            role="tab"
            type="button"
            aria-selected={data.selected_category === "ALL"}
            onClick={() => onChangeCategory("ALL")}
            className={cx(
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 pb-3 text-[13px] whitespace-nowrap transition duration-100 ease-linear",
              data.selected_category === "ALL"
                ? "border-primary font-semibold text-primary"
                : "border-transparent font-medium text-tertiary hover:border-secondary hover:text-primary",
            )}
          >
            <span>Genel</span>
            {typeof data.all_issues_rate_pct === "number" && (
              <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] leading-none font-semibold text-secondary tabular-nums">
                %{data.all_issues_rate_pct.toFixed(1)}
              </span>
            )}
          </button>

          {data.branch_categories.map((c) => {
            const active = data.selected_category === c.category;
            const sev = normalizeSeverity(c.status);
            const pillCls =
              sev === "anomaly"
                ? "bg-error-primary text-error-primary"
                : sev === "chronic"
                  ? "bg-warning-primary text-warning-primary"
                  : "bg-success-primary text-success-primary";

            return (
              <button
                key={c.category}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeCategory(c.category)}
                className={cx(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 pb-3 text-[13px] whitespace-nowrap transition duration-100 ease-linear",
                  active
                    ? "border-primary font-semibold text-primary"
                    : "border-transparent font-medium text-tertiary hover:border-secondary hover:text-primary",
                )}
              >
                <span>{COMPACT_TAB_LABELS[c.category] ?? c.short}</span>
                <span
                  className={cx(
                    "rounded-md px-1.5 py-0.5 text-[11px] leading-none font-semibold tabular-nums",
                    pillCls,
                  )}
                >
                  %{c.rate_pct.toFixed(1)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Calm Untitled UI KPI Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <MetricCard
          label="Şikâyet Oranı"
          value={ratePct}
          prefix="%"
          decimals={1}
          tone={isCriticalRate ? "error" : "default"}
          badge={
            <Badge color="gray" type="pill-color" size="sm" className="tabular-nums">
              {diagnosis.neg_count} yorum
            </Badge>
          }
          subtitle={
            isOverview
              ? `${branch.total_reviews.toLocaleString("tr-TR")} toplam yorum`
              : `Bölge %${diagnosis.region_avg_pct.toFixed(1)} (${diagnosis.delta_pp >= 0 ? "+" : ""}${diagnosis.delta_pp.toFixed(1)}p)`
          }
        />

        <MetricCard
          label="Personel Yükü"
          value={tel.branch.orders_per_staff}
          decimals={1}
          suffix=" sip./kişi"
          subtitle={`${tel.branch.staff_count} çalışan · ${tel.branch.daily_orders} fiş/gün`}
        />

        <MetricCard
          label="Hazırlık Süresi"
          value={tel.branch.avg_prep_minutes}
          decimals={1}
          suffix=" dk"
          subtitle={`Bölge ort. ${tel.region_avg.avg_prep_minutes} dk`}
        />
      </div>
    </div>
  );
}
