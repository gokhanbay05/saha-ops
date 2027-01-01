import { ArrowRight, Clock, MarkerPin01, Star01, Users01, XClose } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { RootCauseBadge, SeverityBadge } from "@/components/domain";
import type { MapBranchPoint, TableBranchRow } from "../../types/api";
import { Sparkline } from "./Sparkline";

interface BranchMapDrawerProps {
  branch: MapBranchPoint;
  tableRow: TableBranchRow | null;
  issueLabel: string;
  onCloseDrawer: () => void;
  onOpenDiagnosis: (branchId: number, categoryOverride?: string) => void;
}

const CATEGORY_SHORT_LABELS: Record<string, string> = {
  Siparis_Dogrulugu_Eksik: "Sipariş / Eksik",
  Sicaklik_Tazelik_Paketleme: "Sıcaklık / Paket",
  Teslimat_Hizi_Kurye: "Hız / Kurye",
  Urun_Lezzet_Hijyen: "Lezzet / Hijyen",
  Fiyat_Porsiyon_Deger: "Fiyat / Porsiyon",
  Platform_Destek_Iade: "Platform / İade",
};

/** Maps Turkish backend Kelley strings to RootCauseBadge codes. */
function resolveRootCauseCode(label?: string | null): string {
  const low = (label ?? "").toLocaleLowerCase("tr");
  if (low.includes("şubeye özel") || low.includes("ic_sistemik")) return "ic_sistemik";
  if (low.includes("yalnızca") || low.includes("tek platform") || low.includes("tekil_3p"))
    return "tekil_3p_kanal";
  if (low.includes("tüm bölgede") || low.includes("bölge") || low.includes("bolgesel"))
    return "bolgesel_sistemik";
  if (low.includes("geçici")) return "gecici_olay";
  if (low.includes("normal")) return "normal_izleme";
  return "genel";
}

/** Inspection side-drawer displayed inside the expanded fullscreen BranchMap view. */
export function BranchMapDrawer({
  branch,
  tableRow,
  issueLabel,
  onCloseDrawer,
  onOpenDiagnosis,
}: BranchMapDrawerProps) {
  return (
    <div className="absolute bottom-3.5 right-3.5 top-14 z-[80] flex w-[calc(100%-1.75rem)] max-w-md flex-col overflow-hidden rounded-2xl bg-primary/95 shadow-xl ring-1 ring-secondary backdrop-blur-md">
      <div className="flex items-start justify-between gap-3 border-b border-secondary px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-md font-semibold text-primary">{branch.short_name}</h3>
            <SeverityBadge
              status={branch.status === "chronic_region" ? "chronic" : branch.status}
              compact
              size="sm"
            />
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs text-tertiary">
            <MarkerPin01 className="size-3.5 shrink-0 text-fg-quaternary" />
            <span className="truncate">{branch.address}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseDrawer}
          aria-label="Şube kartını kapat"
          className="cursor-pointer rounded-lg p-1.5 text-fg-quaternary transition duration-100 hover:bg-primary_hover hover:text-fg-secondary"
        >
          <XClose className="size-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
        <div className="flex items-center justify-between gap-4 rounded-xl bg-secondary p-4 ring-1 ring-secondary">
          <div className="min-w-0 tabular-nums">
            <div className="text-xs font-medium text-tertiary">{issueLabel}</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="text-display-xs font-semibold text-primary">
                %{branch.issue_rate_pct.toFixed(1)}
              </span>
              <span className="text-xs font-medium text-quaternary">
                ({branch.issue_neg_count}/{branch.total_reviews})
              </span>
              <span
                className={`text-xs font-semibold ${branch.delta_pp >= 4 ? "text-error-primary" : "text-tertiary"}`}
              >
                {branch.delta_pp >= 0 ? "+" : ""}
                {branch.delta_pp.toFixed(1)}p
              </span>
            </div>
            <div className="mt-2">
              <RootCauseBadge code={resolveRootCauseCode(branch.kelley_label)} compact size="sm" />
            </div>
          </div>
          {tableRow && (
            <div className="shrink-0 text-right">
              <div className="mb-1 text-[11px] text-quaternary">Son 6 Ay</div>
              <Sparkline
                values={tableRow.sparkline.map((s) => s.rate_pct)}
                isAlert={branch.status === "anomaly"}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 tabular-nums">
          <div className="rounded-xl bg-primary p-3 shadow-xs ring-1 ring-secondary">
            <div className="flex items-center gap-1.5 text-xs text-tertiary">
              <Users01 className="size-3.5 text-fg-quaternary" />
              Personel Yükü
            </div>
            <div className="mt-1 text-sm font-semibold text-primary">
              {branch.orders_per_staff} sip./kişi
            </div>
            <div className="text-xs text-quaternary">
              {branch.staff_count} çalışan · {branch.daily_orders} fiş/gün
            </div>
          </div>
          <div className="rounded-xl bg-primary p-3 shadow-xs ring-1 ring-secondary">
            <div className="flex items-center gap-1.5 text-xs text-tertiary">
              <Clock className="size-3.5 text-fg-quaternary" />
              Hazırlık & Puan
            </div>
            <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-primary">
              <span>{branch.avg_prep_minutes} dk</span>
              <span className="text-quaternary">·</span>
              <span className="inline-flex items-center gap-1">
                {branch.avg_rating}
                <Star01 className="size-3.5 fill-amber-400 text-amber-500" />
              </span>
            </div>
            <div className="text-xs text-quaternary">
              {branch.total_reviews.toLocaleString("tr-TR")} toplam yorum
            </div>
          </div>
        </div>

        {tableRow && (
          <div>
            <div className="mb-2 text-xs font-semibold text-secondary">
              Şubedeki Tüm Sorun Kategorileri
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(tableRow.categories).map(([catKey, cell]) => (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => onOpenDiagnosis(branch.branch_id, catKey)}
                  className="flex cursor-pointer items-center justify-between rounded-lg bg-primary px-3 py-2 text-left text-xs shadow-xs ring-1 ring-secondary transition duration-100 hover:bg-primary_hover hover:ring-primary"
                >
                  <span className="truncate text-tertiary">
                    {CATEGORY_SHORT_LABELS[catKey] || catKey}
                  </span>
                  <span
                    className={`ml-1.5 shrink-0 font-semibold tabular-nums ${cell.status === "anomaly" ? "text-error-primary" : cell.status === "chronic_region" ? "text-warning-primary" : "text-primary"}`}
                  >
                    %{cell.rate_pct.toFixed(1)}{" "}
                    <span className="font-normal text-quaternary">({cell.neg_count})</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-secondary bg-secondary p-4">
        <Button
          color="primary"
          size="md"
          className="w-full"
          iconTrailing={ArrowRight}
          onPress={() => onOpenDiagnosis(branch.branch_id)}
        >
          Kök Neden & Yorum Analizine Git
        </Button>
      </div>
    </div>
  );
}
