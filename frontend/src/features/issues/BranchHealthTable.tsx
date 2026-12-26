import { useMemo, useState } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowRight,
  ChevronDown,
  ChevronSelectorVertical,
  ChevronUp,
  SearchLg,
  Star01,
} from "@untitledui/icons";
import type { CategorySummary, TableBranchRow } from "../../types/api";
import { cx } from "@/utils/cx";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Tabs } from "@/components/application/tabs/tabs";
import { TableCard } from "@/components/application/table/table";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { InfoHelp, RootCauseBadge, SeverityBadge } from "@/components/domain";
import { Sparkline } from "../../components/charts/Sparkline";

export type BranchStatusFilter = "all" | "anomaly" | "chronic_region" | "normal";

interface BranchHealthTableProps {
  rows: TableBranchRow[];
  categoriesSummary: CategorySummary[];
  selectedCategory: string;
  focusedBranchId: number | null;
  statusFilter: BranchStatusFilter;
  onStatusFilterChange: (status: BranchStatusFilter) => void;
  onOpenBranchDiagnosis: (branchId: number, category: string) => void;
}

/** Maps Turkish backend Kelley verdict strings to exact ROOT_CAUSE_BADGES codes. */
function resolveRootCauseCode(label?: string | null): string {
  const low = (label ?? "").toLocaleLowerCase("tr");
  if (low.includes("şubeye özel") || low.includes("ic_sistemik")) return "ic_sistemik";
  if (low.includes("yalnızca") || low.includes("tek platform") || low.includes("tekil_3p"))
    return "tekil_3p_kanal";
  if (low.includes("ürün") || low.includes("ambalaj") || low.includes("merkez_tedarik"))
    return "merkez_tedarik";
  if (low.includes("tüm bölgede") || low.includes("bölge") || low.includes("bolge_kronik"))
    return "bolge_kronik_surec";
  if (low.includes("geçici") || low.includes("normal") || low.includes("izleme"))
    return "gecici_izleme";
  return "ALL";
}

export function BranchHealthTable({
  rows,
  categoriesSummary,
  selectedCategory,
  focusedBranchId,
  statusFilter,
  onStatusFilterChange,
  onOpenBranchDiagnosis,
}: BranchHealthTableProps) {
  const [tableView, setTableView] = useState<"focused" | "matrix">("focused");
  const [sorting, setSorting] = useState<SortingState>([{ id: "issue_rate_pct", desc: true }]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [tbodyRef] = useAutoAnimate<HTMLTableSectionElement>({ duration: 200 });

  const statusCounts = useMemo(() => {
    let anomaly = 0;
    let chronic = 0;
    let normal = 0;
    for (const r of rows) {
      if (r.status === "anomaly") anomaly += 1;
      else if (r.status === "chronic_region") chronic += 1;
      else normal += 1;
    }
    return { all: rows.length, anomaly, chronic, normal };
  }, [rows]);

  const filteredRows = useMemo(
    () => (statusFilter === "all" ? rows : rows.filter((r) => r.status === statusFilter)),
    [rows, statusFilter],
  );

  const columns = useMemo<ColumnDef<TableBranchRow>[]>(() => {
    const branchCol: ColumnDef<TableBranchRow> = {
      accessorKey: "short_name",
      header: "Şube",
      cell: ({ row }) => (
        <div className="min-w-[144px]">
          <div className="font-semibold text-primary">{row.original.short_name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-tertiary tabular-nums">
            <span>{row.original.total_reviews.toLocaleString("tr-TR")} yorum</span>
            <span className="text-quaternary">·</span>
            <span className="inline-flex items-center gap-1 text-secondary">
              <Star01 className="size-3.5 text-fg-warning-secondary" />
              {row.original.avg_rating}
            </span>
          </div>
        </div>
      ),
    };

    if (tableView === "matrix") {
      const catCols: ColumnDef<TableBranchRow>[] = categoriesSummary.map((cat) => ({
        id: cat.category,
        header: cat.short,
        accessorFn: (row) => row.categories[cat.category]?.rate_pct ?? 0,
        cell: ({ row }) => {
          const cell = row.original.categories[cat.category];
          if (!cell) return <span className="text-quaternary">—</span>;
          const isAnom = cell.status === "anomaly";
          const isChronic = cell.status === "chronic_region";
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenBranchDiagnosis(row.original.branch_id, cat.category);
              }}
              className="group cursor-pointer rounded-lg px-2 py-1 text-left tabular-nums transition duration-100 ease-linear hover:bg-secondary"
            >
              <div className="flex items-center gap-1.5">
                {isAnom && <span className="size-2 shrink-0 rounded-full bg-error-solid" />}
                {isChronic && <span className="size-2 shrink-0 rounded-full bg-warning-solid" />}
                <span
                  className={cx(
                    "text-sm group-hover:underline",
                    isAnom ? "font-semibold text-error-primary" : "font-medium text-primary",
                  )}
                >
                  %{cell.rate_pct.toFixed(1)}
                </span>
                <span className="text-xs text-quaternary">({cell.neg_count})</span>
              </div>
              {isAnom && (
                <div className="text-xs font-medium text-error-primary">
                  +{cell.delta_pp.toFixed(1)}p
                </div>
              )}
            </button>
          );
        },
      }));
      return [branchCol, ...catCols];
    }

    return [
      branchCol,
      {
        accessorKey: "status",
        header: "Durum",
        cell: ({ row }) => (
          <SeverityBadge
            status={row.original.status === "chronic_region" ? "chronic" : row.original.status}
            compact
            size="sm"
          />
        ),
      },
      {
        accessorKey: "issue_rate_pct",
        header: () => (
          <span className="inline-flex items-center gap-1">
            Şikâyet & Fark
            <InfoHelp text="Şubenin seçili sorundaki şikâyet oranı ve bölge ortalamasına göre puan farkı." />
          </span>
        ),
        cell: ({ row }) => {
          const d = row.original.delta_pp;
          const deltaTone =
            row.original.status === "anomaly"
              ? "text-error-primary"
              : d > 0
                ? "text-secondary"
                : "text-success-primary";
          return (
            <div className="tabular-nums">
              <div className="flex items-baseline gap-1.5">
                <span
                  className={cx(
                    "text-sm font-semibold",
                    row.original.status === "anomaly" ? "text-error-primary" : "text-primary",
                  )}
                >
                  %{row.original.issue_rate_pct.toFixed(1)}
                </span>
                <span className={cx("text-xs font-medium", deltaTone)}>
                  {d >= 0 ? "+" : ""}
                  {d.toFixed(1)}p
                </span>
              </div>
              <div className="text-xs text-quaternary">
                {row.original.issue_neg_count}/{row.original.total_reviews} yorum
              </div>
            </div>
          );
        },
      },
      {
        id: "sparkline",
        header: "Son 6 Ay",
        enableSorting: false,
        cell: ({ row }) => (
          <Sparkline
            values={row.original.sparkline.map((s) => s.rate_pct)}
            isAlert={row.original.status === "anomaly"}
          />
        ),
      },
      {
        accessorKey: "orders_per_staff",
        header: () => (
          <span className="inline-flex items-center gap-1">
            Personel Yükü
            <InfoHelp text="Günlük toplam sipariş sayısının ortalama vardiya çalışan sayısına bölümü (sipariş / kişi)." />
          </span>
        ),
        cell: ({ row }) => (
          <div className="text-xs text-tertiary tabular-nums">
            <span className="font-semibold text-primary">{row.original.orders_per_staff}</span>{" "}
            sip./kişi
            <div className="text-quaternary">
              {row.original.staff_count} çalışan · {row.original.avg_prep_minutes} dk
            </div>
          </div>
        ),
      },
      {
        accessorKey: "kelley_label",
        header: "Kök Neden",
        cell: ({ row }) => (
          <RootCauseBadge code={resolveRootCauseCode(row.original.kelley_label)} compact size="sm" />
        ),
      },
      {
        id: "action",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <Button
              color="tertiary"
              size="xs"
              aria-label={`${row.original.short_name} analizini aç`}
              iconLeading={ArrowRight}
              onPress={() => onOpenBranchDiagnosis(row.original.branch_id, selectedCategory)}
            />
          </div>
        ),
      },
    ];
  }, [tableView, categoriesSummary, onOpenBranchDiagnosis, selectedCategory]);

  const table = useReactTable({
    data: filteredRows,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const visibleRows = table.getRowModel().rows;

  return (
    <div id="branches-table-card">
      <TableCard.Root size="sm">
        <TableCard.Header
          title="Şube Performans Tablosu"
          badge={`${visibleRows.length} şube`}
          description="Şubeye tıklayarak kök neden analizini açın"
          contentTrailing={
            <div className="flex w-full flex-wrap items-center gap-2.5 md:w-auto">
              <Input
                size="sm"
                icon={SearchLg}
                placeholder="Şube ara..."
                value={globalFilter}
                onChange={(val) => setGlobalFilter(val)}
                className="w-full sm:w-52"
              />
              <Tabs
                selectedKey={tableView}
                onSelectionChange={(key) => setTableView(String(key) as "focused" | "matrix")}
                className="w-auto"
              >
                <Tabs.List aria-label="Tablo görünümü" type="button-border" size="sm">
                  <Tabs.Item id="focused">Seçili Sorun</Tabs.Item>
                  <Tabs.Item id="matrix">6 Sorun</Tabs.Item>
                </Tabs.List>
              </Tabs>
            </div>
          }
        />

        {/* Slim Status Filter Bar */}
        <div className="border-b border-secondary bg-secondary_subtle px-4 py-2.5 md:px-5">
          <Tabs
            selectedKey={statusFilter}
            onSelectionChange={(key) => onStatusFilterChange(String(key) as BranchStatusFilter)}
            className="w-auto"
          >
            <Tabs.List aria-label="Durum filtresi" type="button-gray" size="sm" className="overflow-x-auto">
              <Tabs.Item id="all" badge={statusCounts.all}>
                Tümü
              </Tabs.Item>
              <Tabs.Item id="anomaly" badge={statusCounts.anomaly}>
                <span className="size-1.5 rounded-full bg-error-solid" />
                <span>Anomali</span>
              </Tabs.Item>
              <Tabs.Item id="chronic_region" badge={statusCounts.chronic}>
                <span className="size-1.5 rounded-full bg-warning-solid" />
                <span>Kronik</span>
              </Tabs.Item>
              <Tabs.Item id="normal" badge={statusCounts.normal}>
                <span className="size-1.5 rounded-full bg-success-solid" />
                <span>Normal</span>
              </Tabs.Item>
            </Tabs.List>
          </Tabs>
        </div>

        <div className="max-h-[520px] overflow-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 border-b border-secondary bg-secondary">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => {
                    const sortDir = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        className="whitespace-nowrap px-5 py-2.5 text-xs font-semibold text-quaternary"
                      >
                        {header.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex cursor-pointer items-center gap-1 transition duration-100 ease-linear hover:text-secondary"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sortDir === "asc" ? (
                              <ChevronUp className="size-3.5 text-primary" />
                            ) : sortDir === "desc" ? (
                              <ChevronDown className="size-3.5 text-primary" />
                            ) : (
                              <ChevronSelectorVertical className="size-3.5 text-fg-quaternary" />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>

            <tbody ref={tbodyRef} className="divide-y divide-secondary bg-primary text-sm">
              {visibleRows.map((row) => (
                <tr
                  key={row.original.branch_id}
                  onClick={() => onOpenBranchDiagnosis(row.original.branch_id, selectedCategory)}
                  className={cx(
                    "cursor-pointer transition-colors duration-100 ease-linear hover:bg-primary_hover",
                    focusedBranchId === row.original.branch_id && "bg-secondary_subtle",
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-5 py-3.5 align-middle text-tertiary">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}

              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="px-5">
                    <EmptyState
                      size="sm"
                      icon={SearchLg}
                      title="Filtreye uygun şube bulunamadı"
                      description="Arama terimini veya durum filtresini değiştirerek tekrar deneyin."
                      action={
                        (globalFilter || statusFilter !== "all") && (
                          <Button
                            color="secondary"
                            size="sm"
                            onPress={() => {
                              setGlobalFilter("");
                              onStatusFilterChange("all");
                            }}
                          >
                            Filtreleri Temizle
                          </Button>
                        )
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </TableCard.Root>
    </div>
  );
}
