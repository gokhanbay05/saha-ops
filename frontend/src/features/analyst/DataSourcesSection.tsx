import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle, Code02, Trash01, UploadCloud01 } from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { useToast } from "@/context/ToastContext";
import type {
  ConnectorTestResponse,
  DataSourceConnector,
  IngestionConnectorsResponse,
  IngestionRunLogItem,
} from "@/types/api";
import { cx } from "@/utils/cx";
import { Badge, BadgeWithDot } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { SearchableSelect, type SearchableOption } from "@/components/domain";
import { DataSourceConnectorCard, type ConnectorDraft } from "./DataSourceConnectorCard";
import { DataSourceLogsTable } from "./DataSourceLogsTable";
import { ApiContractModal } from "./ApiContractModal";
import { CsvImportModal } from "./CsvImportModal";

const SCENARIO_ORDER = ["normal", "positive_recovery", "partial_improvement", "platform_crisis"] as const;
const errMsg = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

function formatSyncTime(iso: string | null): string {
  if (!iso) return "Henüz yok";
  const date = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(iso) ? iso : `${iso}Z`);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const toDraft = (c: DataSourceConnector): ConnectorDraft => ({
  endpoint_url: c.endpoint_url,
  api_key: c.api_key,
  poll_interval_sec: String(c.poll_interval_sec),
  batch_size: String(c.batch_size),
});

function isDraftDirty(c: DataSourceConnector, d: ConnectorDraft): boolean {
  return (
    d.endpoint_url.trim() !== c.endpoint_url ||
    d.api_key.trim() !== c.api_key ||
    Number(d.poll_interval_sec) !== c.poll_interval_sec ||
    (c.source_type.startsWith("reviews") && Number(d.batch_size) !== c.batch_size)
  );
}

export function DataSourcesSection() {
  const { toast } = useToast();
  const [data, setData] = useState<IngestionConnectorsResponse | null>(null);
  const [logs, setLogs] = useState<IngestionRunLogItem[]>([]);
  const [drafts, setDrafts] = useState<Record<number, ConnectorDraft>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [savingScenario, setSavingScenario] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const initIds = useRef<Set<number>>(new Set());

  const loadAll = useCallback(
    async (syncDrafts = false) => {
      try {
        const [connRes, logRes] = await Promise.all([
          apiRequest<IngestionConnectorsResponse>("/api/ingestion/connectors"),
          apiRequest<{ items: IngestionRunLogItem[] }>("/api/ingestion/logs?limit=25"),
        ]);
        setData(connRes);
        setLogs(logRes.items);
        setDrafts((prev) => {
          const next = { ...prev };
          for (const c of connRes.connectors) {
            if (syncDrafts || !initIds.current.has(c.id)) {
              next[c.id] = toDraft(c);
              initIds.current.add(c.id);
            }
          }
          return next;
        });
      } catch (err) {
        toast.error(errMsg(err, "Veri kaynakları yüklenemedi."));
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void loadAll(true);
  }, [loadAll]);

  const activeCount = useMemo(
    () => (data?.connectors ?? []).filter((c) => c.is_active).length,
    [data?.connectors],
  );
  const anyActive = activeCount > 0;

  useEffect(() => {
    if (!anyActive) return;
    const timer = window.setInterval(() => {
      void loadAll(false);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [anyActive, loadAll]);

  const branchOptions = useMemo<SearchableOption[]>(
    () => [
      { value: "all", label: "Tüm Şubeler" },
      ...(data?.branches ?? []).map((b) => ({ value: String(b.id), label: b.short_name })),
    ],
    [data?.branches],
  );

  const scenarioKeys = useMemo(() => {
    const keys = Object.keys(data?.workspace.scenarios ?? {});
    const ordered = SCENARIO_ORDER.filter((k) => keys.includes(k));
    return [...ordered, ...keys.filter((k) => !ordered.includes(k as (typeof SCENARIO_ORDER)[number]))];
  }, [data?.workspace.scenarios]);

  async function persistConnector(
    c: DataSourceConnector,
    draft: ConnectorDraft,
    nextActive?: boolean,
  ) {
    setBusyId(c.id);
    try {
      const updated = await apiRequest<DataSourceConnector>(`/api/ingestion/connectors/${c.id}`, {
        method: "PUT",
        body: JSON.stringify({
          endpoint_url: draft.endpoint_url.trim(),
          api_key: draft.api_key.trim(),
          poll_interval_sec: Number(draft.poll_interval_sec),
          ...(c.source_type.startsWith("reviews") ? { batch_size: Number(draft.batch_size) } : {}),
          ...(nextActive !== undefined ? { is_active: nextActive } : {}),
        }),
      });
      setDrafts((prev) => ({ ...prev, [c.id]: toDraft(updated) }));
      if (nextActive === true) toast.success(`${c.name} başlatıldı.`);
      else if (nextActive === false) toast.success(`${c.name} duraklatıldı.`);
      else toast.success(`${c.name} güncellendi.`);
      await loadAll(false);
    } catch (err) {
      toast.error(errMsg(err, "Bağlantı güncellenemedi."));
    } finally {
      setBusyId(null);
    }
  }

  function handlePatchDraft(c: DataSourceConnector, patch: Partial<ConnectorDraft>, autoSave = false) {
    const current = drafts[c.id] ?? toDraft(c);
    const next = { ...current, ...patch };
    setDrafts((prev) => ({ ...prev, [c.id]: next }));
    if (autoSave && !c.is_active) {
      void persistConnector(c, next);
    }
  }

  function handleCommitDraft(c: DataSourceConnector) {
    const draft = drafts[c.id];
    if (!draft || c.is_active || !isDraftDirty(c, draft)) return;
    void persistConnector(c, draft);
  }

  async function handleTestConnector(c: DataSourceConnector) {
    const d = drafts[c.id];
    setTestingId(c.id);
    try {
      const res = await apiRequest<ConnectorTestResponse>(`/api/ingestion/connectors/${c.id}/test`, {
        method: "POST",
        body: JSON.stringify({
          endpoint_url: d?.endpoint_url.trim() || c.endpoint_url,
          api_key: d?.api_key.trim() ?? c.api_key,
        }),
      });
      if (res.ok) toast.success(`Bağlantı başarılı (${res.latency_ms} ms · ${res.sample_count} kayıt).`);
      else toast.error(`Bağlantı hatası (${res.latency_ms} ms): ${res.message}`);
    } catch (err) {
      toast.error(errMsg(err, "Bağlantı testi başarısız."));
    } finally {
      setTestingId(null);
    }
  }

  async function handleScenarioChange(nextScenario: string, nextBranchValue: string) {
    if (!data?.workspace.is_demo_mode) return;
    setSavingScenario(true);
    try {
      await apiRequest("/api/ingestion/demo-scenario", {
        method: "PUT",
        body: JSON.stringify({
          demo_scenario: nextScenario,
          demo_target_branch_id: nextBranchValue === "all" ? null : Number(nextBranchValue),
        }),
      });
      toast.success(`Demo senaryosu "${data.workspace.scenarios[nextScenario]?.label ?? nextScenario}" seçildi.`);
      await loadAll(false);
    } catch (err) {
      toast.error(errMsg(err, "Senaryo güncellenemedi."));
    } finally {
      setSavingScenario(false);
    }
  }

  async function handleResetStream() {
    setResetting(true);
    try {
      const res = await apiRequest<{ deleted_reviews: number; deleted_metrics: number }>(
        "/api/ingestion/reset-live-stream",
        { method: "POST" },
      );
      toast.success(`Canlı akış sıfırlandı (${res.deleted_reviews} yorum temizlendi).`);
      await loadAll(true);
    } catch (err) {
      toast.error(errMsg(err, "Canlı akış sıfırlanamadı."));
    } finally {
      setResetting(false);
    }
  }

  if (loading && !data) {
    return <div className="py-12 text-center text-sm text-tertiary">Veri kaynakları yükleniyor...</div>;
  }
  if (!data) return null;

  const syncTimes = data.connectors
    .map((c) => c.last_synced_at)
    .filter((v): v is string => Boolean(v))
    .sort();
  const latestSync = syncTimes.length > 0 ? syncTimes[syncTimes.length - 1] : null;

  const targetBranchVal =
    data.workspace.demo_target_branch_id != null ? String(data.workspace.demo_target_branch_id) : "all";

  return (
    <div data-tour="sys-sources" className="space-y-6">
      {/* Clean SaaS KPI Strip */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-primary px-5 py-4 ring-1 ring-secondary">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-tertiary">Aktif Bağlantılar</span>
            <BadgeWithDot color={anyActive ? "success" : "gray"} type="pill-color" size="sm">
              {anyActive ? "Akış Açık" : "Duraklatıldı"}
            </BadgeWithDot>
          </div>
          <div className="mt-2 text-[26px] leading-none font-semibold tracking-[-0.03em] text-primary tabular-nums">
            {activeCount} / {data.connectors.length}
          </div>
        </div>

        <div className="rounded-2xl bg-primary px-5 py-4 ring-1 ring-secondary">
          <span className="text-[13px] font-medium text-tertiary">Alınan Canlı Yorumlar</span>
          <div className="mt-2 text-[26px] leading-none font-semibold tracking-[-0.03em] text-primary tabular-nums">
            {data.live_review_count.toLocaleString("tr-TR")}
          </div>
        </div>

        <div className="rounded-2xl bg-primary px-5 py-4 ring-1 ring-secondary">
          <span className="text-[13px] font-medium text-tertiary">Son Senkronizasyon</span>
          <div className="mt-2 text-lg leading-tight font-semibold tracking-[-0.02em] text-primary tabular-nums">
            {formatSyncTime(latestSync)}
          </div>
        </div>
      </section>

      {/* Demo-Mode-Only Scenario Bar */}
      {data.workspace.is_demo_mode && (
        <section className="rounded-2xl bg-primary p-5 ring-1 ring-secondary">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge type="modern" color="gray" size="sm">
              Demo Modu · Sağlayıcı Senaryosu
            </Badge>
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchableSelect
                size="sm"
                value={targetBranchVal}
                onChange={(val) => void handleScenarioChange(data.workspace.demo_scenario, val)}
                options={branchOptions}
                placeholder="Hedef Şube"
                searchPlaceholder="Şube ara..."
                className="w-48"
                disabled={savingScenario}
                ariaLabel="Senaryo hedef şubesi"
              />
              <Button
                color="secondary-destructive"
                size="sm"
                iconLeading={Trash01}
                isLoading={resetting}
                showTextWhileLoading
                onPress={() => void handleResetStream()}
              >
                Canlı Akışı Sıfırla
              </Button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {scenarioKeys.map((key) => {
              const meta = data.workspace.scenarios[key];
              const selected = data.workspace.demo_scenario === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={savingScenario}
                  onClick={() => void handleScenarioChange(key, targetBranchVal)}
                  className={cx(
                    "flex cursor-pointer flex-col items-start rounded-xl px-3.5 py-3 text-left transition duration-150 disabled:opacity-60",
                    selected
                      ? "bg-secondary_subtle ring-2 ring-brand"
                      : "bg-primary ring-1 ring-secondary hover:bg-primary_hover hover:ring-primary",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-primary">{meta.label}</span>
                    {selected && <CheckCircle className="size-4 shrink-0 text-brand-secondary" />}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-tertiary">{meta.description}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Historical CSV Import Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-primary px-5 py-3.5 ring-1 ring-secondary">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-primary">API Bağlantıları & Toplu Veri Aktarımı</h3>
          <p className="text-xs text-tertiary">
            Canlı uç noktaları yapılandırın veya geçmiş yorum ve operasyon verilerini CSV ile yükleyin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            color="secondary"
            size="sm"
            iconLeading={Code02}
            onPress={() => setContractOpen(true)}
          >
            API Formatı
          </Button>
          <Button
            color="secondary"
            size="sm"
            iconLeading={UploadCloud01}
            onPress={() => setCsvOpen(true)}
          >
            Geçmiş Veri Yükle (CSV)
          </Button>
        </div>
      </div>

      {/* Connector Cards */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {data.connectors.map((c) => {
          const draft = drafts[c.id] ?? toDraft(c);
          return (
            <DataSourceConnectorCard
              key={c.id}
              connector={c}
              draft={draft}
              busy={busyId === c.id}
              testing={testingId === c.id}
              lastSyncedLabel={formatSyncTime(c.last_synced_at)}
              onPatchDraft={(patch, autoSave) => handlePatchDraft(c, patch, autoSave)}
              onCommitDraft={() => handleCommitDraft(c)}
              onToggle={(nextActive) => void persistConnector(c, draft, nextActive)}
              onTest={() => void handleTestConnector(c)}
            />
          );
        })}
      </section>

      <DataSourceLogsTable
        logs={logs}
        anyActive={anyActive}
        scenarios={data.workspace.scenarios}
        formatTime={formatSyncTime}
        onRefresh={() => void loadAll(false)}
      />

      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImported={() => void loadAll(false)}
      />

      <ApiContractModal open={contractOpen} onClose={() => setContractOpen(false)} />
    </div>
  );
}
