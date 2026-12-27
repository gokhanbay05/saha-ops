import { RefreshCcw01 } from "@untitledui/icons";
import type { DemoScenarioMeta, IngestionRunLogItem } from "@/types/api";
import { Table, TableCard } from "@/components/application/table/table";
import { BadgeWithDot } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";

export interface DataSourceLogsTableProps {
  logs: IngestionRunLogItem[];
  anyActive: boolean;
  scenarios: Record<string, DemoScenarioMeta>;
  formatTime: (iso: string | null) => string;
  onRefresh: () => void;
}

export function DataSourceLogsTable({
  logs,
  anyActive,
  scenarios,
  formatTime,
  onRefresh,
}: DataSourceLogsTableProps) {
  return (
    <TableCard.Root size="sm">
      <TableCard.Header
        title="Otomatik Çekim & ABSA Geçmişi"
        badge={anyActive ? "Canlı · 6 sn" : `${logs.length} kayıt`}
        description="Periyodik çalışan kaynakların son çekim turları, eklenen kayıt sayıları ve Gemini ABSA işleme süreleri."
        contentTrailing={
          <Button color="secondary" size="sm" iconLeading={RefreshCcw01} onPress={onRefresh}>
            Yenile
          </Button>
        }
      />
      <Table aria-label="Otomatik çekim ve ABSA geçmişi">
        <Table.Header>
          <Table.Head id="time" isRowHeader label="Zaman" />
          <Table.Head id="source" label="Kaynak" />
          <Table.Head id="scenario" label="Senaryo" />
          <Table.Head id="counts" label="Çekilen / Eklenen" />
          <Table.Head id="absa" label="ABSA Süresi" />
          <Table.Head id="status" label="Durum" />
          <Table.Head id="message" label="Özet / Mesaj" />
        </Table.Header>
        <Table.Body
          items={logs}
          renderEmptyState={() => (
            <div className="px-5 py-10 text-center text-sm text-tertiary">
              Henüz otomatik çekim kaydı yok. Yukarıdaki anahtardan bir kaynağı aktif edin.
            </div>
          )}
        >
          {(item) => {
            const statusColor =
              item.status === "ok" ? "success" : item.status === "error" ? "error" : "gray";
            const statusText =
              item.status === "ok" ? "Başarılı" : item.status === "error" ? "Hata" : "Atlandı";

            return (
              <Table.Row id={item.id}>
                <Table.Cell className="whitespace-nowrap tabular-nums">
                  {formatTime(item.created_at)}
                </Table.Cell>
                <Table.Cell className="whitespace-nowrap font-medium text-primary">
                  {item.connector_name || "—"}
                </Table.Cell>
                <Table.Cell className="whitespace-nowrap text-secondary">
                  {scenarios[item.scenario_used]?.label ?? (item.scenario_used || "—")}
                </Table.Cell>
                <Table.Cell className="whitespace-nowrap tabular-nums">
                  {item.records_fetched} / {item.records_inserted}
                </Table.Cell>
                <Table.Cell className="whitespace-nowrap tabular-nums">
                  {item.source_type === "reviews" && item.absa_duration_ms > 0
                    ? `${item.absa_duration_ms.toLocaleString("tr-TR")} ms`
                    : "—"}
                </Table.Cell>
                <Table.Cell className="whitespace-nowrap">
                  <BadgeWithDot color={statusColor} type="pill-color" size="sm">
                    {statusText}
                  </BadgeWithDot>
                </Table.Cell>
                <Table.Cell className="min-w-[220px] text-secondary">
                  {item.message || "—"}
                </Table.Cell>
              </Table.Row>
            );
          }}
        </Table.Body>
      </Table>
    </TableCard.Root>
  );
}
