import { useEffect, useMemo, useRef, useState } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { Database01, Edit02, SearchLg } from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { useToast } from "@/context/ToastContext";
import type { OperationalMetricRecord } from "@/types/api";
import { Button } from "@/components/base/buttons/button";
import { Badge } from "@/components/base/badges/badges";
import { Input } from "@/components/base/input/input";
import { TableCard } from "@/components/application/table/table";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { SearchableSelect, type SearchableOption } from "@/components/domain";

type TelemetrySort = "branch" | "workload_desc" | "prep_desc" | "orders_desc";

const SOURCE_LABELS: Record<string, string> = {
  calibrated_synthetic: "Sistem Kaydı",
  erp_live: "Sistem Kaydı",
  branch_manager_updated: "Şube Müdürü",
  analyst_updated: "Analist",
};

const SOURCE_FILTER_OPTIONS: SearchableOption[] = [
  { value: "all", label: "Tüm Kaynaklar" },
  { value: "calibrated_synthetic", label: "Sistem Kaydı" },
  { value: "branch_manager_updated", label: "Şube Müdürü" },
  { value: "analyst_updated", label: "Analist" },
];

const SORT_OPTIONS: SearchableOption[] = [
  { value: "branch", label: "Sırala: Şube Adı" },
  { value: "workload_desc", label: "Sırala: Personel Yükü ↓" },
  { value: "prep_desc", label: "Sırala: Hazırlık Süresi ↓" },
  { value: "orders_desc", label: "Sırala: Günlük Sipariş ↓" },
];

/**
 * Monthly operational telemetry audit & inline override table built on Untitled UI TableCard.
 * Automatically defaults to the latest available reporting month.
 */
export function DataAuditSection() {
  const { toast } = useToast();
  const [tbodyRef] = useAutoAnimate<HTMLTableSectionElement>();

  const [telemetry, setTelemetry] = useState<OperationalMetricRecord[]>([]);
  const [branchSearch, setBranchSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [sortBy, setSortBy] = useState<TelemetrySort>("branch");
  const monthInitializedRef = useRef(false);

  const [editingRowId, setEditingRowId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState({
    staff_count: "15",
    daily_orders: "330",
    avg_prep_minutes: "14",
    courier_count: 5,
  });
  const [savingMetric, setSavingMetric] = useState(false);

  useEffect(() => {
    apiRequest<{ items: OperationalMetricRecord[] }>("/api/analyst/operational-metrics")
      .then((res) => setTelemetry(res.items))
      .catch(() => {});
  }, []);

  const availableMonths = useMemo(() => {
    const seen = new Map<string, string>();
    telemetry.forEach((t) => seen.set(t.month_key, t.month_label));
    return Array.from(seen.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [telemetry]);

  useEffect(() => {
    if (!monthInitializedRef.current && availableMonths.length > 0) {
      monthInitializedRef.current = true;
      setMonthFilter(availableMonths[0][0]);
    }
  }, [availableMonths]);

  const monthOptions = useMemo<SearchableOption[]>(
    () => [
      { value: "all", label: "Tüm Aylar" },
      ...availableMonths.map(([k, lbl]) => ({ value: k, label: lbl })),
    ],
    [availableMonths],
  );

  const filteredTelemetry = useMemo(() => {
    const q = branchSearch.trim().toLocaleLowerCase("tr-TR");
    const filtered = telemetry.filter((m) => {
      if (q && !m.branch_name.toLocaleLowerCase("tr-TR").includes(q)) return false;
      if (monthFilter !== "all" && m.month_key !== monthFilter) return false;
      if (sourceFilter !== "all") {
        if (sourceFilter === "calibrated_synthetic") {
          if (m.data_source !== "calibrated_synthetic" && m.data_source !== "erp_live") return false;
        } else if (m.data_source !== sourceFilter) {
          return false;
        }
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "workload_desc") return b.orders_per_staff - a.orders_per_staff;
      if (sortBy === "prep_desc") return b.avg_prep_minutes - a.avg_prep_minutes;
      if (sortBy === "orders_desc") return b.daily_orders - a.daily_orders;
      const nameCmp = a.branch_name.localeCompare(b.branch_name, "tr-TR");
      return nameCmp !== 0 ? nameCmp : b.month_key.localeCompare(a.month_key);
    });
  }, [telemetry, branchSearch, monthFilter, sourceFilter, sortBy]);

  async function handleSaveMetric(id: number) {
    const staff_count = Number(editDraft.staff_count);
    const daily_orders = Number(editDraft.daily_orders);
    const avg_prep_minutes = Number(editDraft.avg_prep_minutes);

    if (!Number.isFinite(staff_count) || !Number.isFinite(daily_orders) || !Number.isFinite(avg_prep_minutes)) {
      toast.error("Lütfen geçerli sayısal değerler girin.");
      return;
    }

    setSavingMetric(true);
    try {
      const updated = await apiRequest<OperationalMetricRecord>(
        `/api/analyst/operational-metrics/${id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            staff_count,
            daily_orders,
            avg_prep_minutes,
            courier_count: editDraft.courier_count,
          }),
        },
      );
      setTelemetry((prev) =>
        prev.map((m) =>
          m.id === id
            ? {
                ...m,
                staff_count: updated.staff_count,
                daily_orders: updated.daily_orders,
                orders_per_staff: updated.orders_per_staff,
                avg_prep_minutes: updated.avg_prep_minutes,
                courier_count: updated.courier_count,
                data_source: updated.data_source,
              }
            : m,
        ),
      );
      setEditingRowId(null);
      toast.success("Operasyonel veri kaydı güncellendi.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Veri kaydı güncellenemedi.");
    } finally {
      setSavingMetric(false);
    }
  }

  return (
    <TableCard.Root size="sm">
      <TableCard.Header
        title="Veri Denetimi & Düzeltme"
        description="Şubelerin dönemsel çalışan, günlük sipariş ve hazırlık süresi kayıtlarını denetleyin veya hatalı kayıtları düzeltin."
        badge={`${filteredTelemetry.length} dönem kaydı`}
      />

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-secondary bg-secondary_subtle px-5 py-3.5">
        <div className="min-w-[190px] flex-1 sm:max-w-[240px]">
          <Input
            size="sm"
            icon={SearchLg}
            value={branchSearch}
            onChange={setBranchSearch}
            placeholder="Şube ara..."
          />
        </div>

        <SearchableSelect
          size="sm"
          value={monthFilter}
          onChange={setMonthFilter}
          options={monthOptions}
          placeholder="Ay seçiniz"
          searchPlaceholder="Ay ara..."
          ariaLabel="Ay filtresi"
          className="w-[155px]"
        />

        <SearchableSelect
          size="sm"
          value={sourceFilter}
          onChange={setSourceFilter}
          options={SOURCE_FILTER_OPTIONS}
          placeholder="Veri kaynağı"
          searchPlaceholder="Kaynak ara..."
          ariaLabel="Veri kaynağı filtresi"
          className="w-[160px]"
        />

        <SearchableSelect
          size="sm"
          value={sortBy}
          onChange={(v) => setSortBy(v as TelemetrySort)}
          options={SORT_OPTIONS}
          placeholder="Sıralama"
          searchPlaceholder="Sıralama ara..."
          ariaLabel="Sıralama"
          className="w-[195px]"
          dropdownMinWidth={220}
        />
      </div>

      {/* Table (fixed column widths so inline editing never shifts layout) */}
      <div className="max-h-[560px] overflow-y-auto overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed border-collapse text-left text-sm">
          <colgroup>
            <col className="w-[18%]" />
            <col className="w-[11%]" />
            <col className="w-[12%]" />
            <col className="w-[13%]" />
            <col className="w-[9%]" />
            <col className="w-[11%]" />
            <col className="w-[12%]" />
            <col className="w-[14%]" />
          </colgroup>
          <thead className="sticky top-0 z-10 border-b border-secondary bg-secondary text-xs font-semibold text-quaternary">
            <tr>
              <th className="truncate px-4 py-3 pl-5">Şube</th>
              <th className="truncate px-3 py-3">Ay</th>
              <th className="truncate px-3 py-3">Vardiya</th>
              <th className="truncate px-3 py-3">Günlük Sip.</th>
              <th className="truncate px-3 py-3">Sip./Kişi</th>
              <th className="truncate px-3 py-3">Hazırlık (dk)</th>
              <th className="truncate px-3 py-3">Veri Kaynağı</th>
              <th className="truncate px-4 py-3 pr-5 text-right">İşlem</th>
            </tr>
          </thead>
          <tbody ref={tbodyRef} className="divide-y divide-secondary tabular-nums">
            {filteredTelemetry.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-6">
                  <EmptyState
                    icon={Database01}
                    size="sm"
                    title="Operasyonel kayıt bulunamadı"
                    description="Seçili ay, şube veya kaynak filtresine uygun veri kaydı yok."
                  />
                </td>
              </tr>
            ) : (
              filteredTelemetry.map((m) => {
                const isEditing = editingRowId === m.id;
                const badgeColor =
                  m.data_source === "branch_manager_updated"
                    ? "warning"
                    : m.data_source === "analyst_updated"
                      ? "brand"
                      : "gray";

                return (
                  <tr key={m.id} className="h-[54px] transition-colors hover:bg-primary_hover">
                    <td className="truncate px-4 py-2.5 pl-5 font-semibold text-primary">
                      {m.branch_name}
                    </td>
                    <td className="truncate px-3 py-2.5 text-tertiary">{m.month_label}</td>
                    <td className="px-3 py-2.5 text-primary">
                      {isEditing ? (
                        <Input
                          type="number"
                          size="sm"
                          aria-label="Vardiya çalışanı"
                          value={editDraft.staff_count}
                          onChange={(val) =>
                            setEditDraft((prev) => ({ ...prev, staff_count: val }))
                          }
                          className="w-full max-w-[76px]"
                          inputClassName="tabular-nums py-1"
                        />
                      ) : (
                        m.staff_count
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-primary">
                      {isEditing ? (
                        <Input
                          type="number"
                          size="sm"
                          aria-label="Günlük sipariş"
                          value={editDraft.daily_orders}
                          onChange={(val) =>
                            setEditDraft((prev) => ({ ...prev, daily_orders: val }))
                          }
                          className="w-full max-w-[84px]"
                          inputClassName="tabular-nums py-1"
                        />
                      ) : (
                        m.daily_orders
                      )}
                    </td>
                    <td className="truncate px-3 py-2.5 font-semibold text-primary">
                      {m.orders_per_staff}
                    </td>
                    <td className="px-3 py-2.5 text-primary">
                      {isEditing ? (
                        <Input
                          type="number"
                          size="sm"
                          aria-label="Hazırlık süresi"
                          value={editDraft.avg_prep_minutes}
                          onChange={(val) =>
                            setEditDraft((prev) => ({ ...prev, avg_prep_minutes: val }))
                          }
                          className="w-full max-w-[76px]"
                          inputClassName="tabular-nums py-1"
                        />
                      ) : (
                        m.avg_prep_minutes
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge
                        type={badgeColor === "gray" ? "modern" : "pill-color"}
                        color={badgeColor}
                        size="sm"
                      >
                        {SOURCE_LABELS[m.data_source] || m.data_source}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 pr-5 text-right">
                      {isEditing ? (
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            color="primary"
                            size="xs"
                            isLoading={savingMetric}
                            showTextWhileLoading
                            onPress={() => void handleSaveMetric(m.id)}
                          >
                            Kaydet
                          </Button>
                          <Button
                            color="tertiary"
                            size="xs"
                            onPress={() => setEditingRowId(null)}
                          >
                            İptal
                          </Button>
                        </div>
                      ) : (
                        <Button
                          color="secondary"
                          size="xs"
                          iconLeading={Edit02}
                          onPress={() => {
                            setEditingRowId(m.id);
                            setEditDraft({
                              staff_count: String(m.staff_count),
                              daily_orders: String(m.daily_orders),
                              avg_prep_minutes: String(m.avg_prep_minutes),
                              courier_count: m.courier_count,
                            });
                          }}
                        >
                          Düzelt
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </TableCard.Root>
  );
}
