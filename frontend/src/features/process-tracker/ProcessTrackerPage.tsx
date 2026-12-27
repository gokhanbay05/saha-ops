import { useEffect, useMemo, useState } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import {
  AlertCircle,
  Check,
  CheckCircle,
  CheckDone01,
  Clock,
  MessageChatSquare,
  RefreshCcw01,
  SearchLg,
  Send01,
  Trash01,
} from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import type { ActionCase } from "@/types/api";
import { Button } from "@/components/base/buttons/button";
import { BadgeWithDot } from "@/components/base/badges/badges";
import type { BadgeColors } from "@/components/base/badges/badge-types";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { Tabs } from "@/components/application/tabs/tabs";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { InfoHelp, RootCauseBadge } from "@/components/domain";
import { cx } from "@/utils/cx";
import { SimulationComparisonCard } from "./SimulationComparisonCard";

interface ProcessTrackerPageProps {
  initialCaseId?: number | null;
  onCasesChanged?: () => void;
}

type StatusTabKey = "all" | "active" | "waiting_manager_approval" | "closed";

const STATUS_META: Record<ActionCase["status"], { label: string; color: BadgeColors }> = {
  waiting_manager_approval: { label: "Onay Bekliyor", color: "brand" },
  waiting_branch_feedback: { label: "Şube Bekliyor", color: "warning" },
  revision_requested: { label: "Revizyon İstendi", color: "error" },
  closed: { label: "Tamamlandı", color: "success" },
};

const ACTION_LABELS: Record<string, string> = {
  created: "Başlatıldı",
  approved: "Onaylandı",
  branch_feedback: "Şube Bildirimi",
  revision_requested: "Revizyon İstendi",
  reopened: "Geri Besleme",
  closed: "Kapatıldı",
};

const STEP_FALLBACKS: Record<number, string> = {
  1: "Planlandı",
  2: "Saha Uygulaması",
  3: "Değerlendirme & Kapanış",
};

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * Closed-loop 3-step PDCA action tracker with airy Untitled UI layout:
 * open header, underline status tabs + search bar below header, and
 * equal-height 12-column Master-Detail workspace.
 */
export function ProcessTrackerPage({
  initialCaseId = null,
  onCasesChanged,
}: ProcessTrackerPageProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [listRef] = useAutoAnimate<HTMLDivElement>();

  const [allCases, setAllCases] = useState<ActionCase[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(initialCaseId);
  const [statusTab, setStatusTab] = useState<StatusTabKey>("all");
  const [caseSearch, setCaseSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [planDraft, setPlanDraft] = useState("");
  const [targetDraft, setTargetDraft] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadCases(keepSelectionId?: number | null) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ items: ActionCase[] }>("/api/cases?status=all");
      setAllCases(res.items);
      const desired = keepSelectionId ?? selectedId;
      setSelectedId(
        desired && res.items.some((c) => c.id === desired)
          ? desired
          : (res.items[0]?.id ?? null),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Süreçler yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }

  async function refreshCaseSilently(caseId: number) {
    try {
      const res = await apiRequest<{ items: ActionCase[] }>("/api/cases?status=all");
      setAllCases(res.items);
      if (res.items.some((c) => c.id === caseId)) {
        setSelectedId(caseId);
      }
    } catch {
      /* silent background refresh */
    }
  }

  useEffect(() => {
    void loadCases(initialCaseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCaseId]);

  const tabCounts = useMemo(() => {
    let active = 0;
    let approval = 0;
    let closed = 0;
    for (const c of allCases) {
      if (c.status === "waiting_branch_feedback" || c.status === "revision_requested") active += 1;
      else if (c.status === "waiting_manager_approval") approval += 1;
      else if (c.status === "closed") closed += 1;
    }
    return { all: allCases.length, active, waiting_manager_approval: approval, closed };
  }, [allCases]);

  const filteredCases = useMemo(() => {
    const q = caseSearch.trim().toLocaleLowerCase("tr-TR");
    return allCases.filter((c) => {
      if (statusTab === "active") {
        if (c.status !== "waiting_branch_feedback" && c.status !== "revision_requested") return false;
      } else if (statusTab === "waiting_manager_approval") {
        if (c.status !== "waiting_manager_approval") return false;
      } else if (statusTab === "closed") {
        if (c.status !== "closed") return false;
      }
      if (!q) return true;
      return `${c.branch_name} ${c.title} ${c.case_code} ${c.category_label}`
        .toLocaleLowerCase("tr-TR")
        .includes(q);
    });
  }, [allCases, statusTab, caseSearch]);

  const selectedCase =
    filteredCases.find((c) => c.id === selectedId) ?? filteredCases[0] ?? null;

  useEffect(() => {
    if (!selectedCase) return;
    setPlanDraft(selectedCase.action_plan);
    setTargetDraft(String(selectedCase.target_rate_pct));
    setNote("");
  }, [selectedCase?.id, selectedCase?.current_step, selectedCase?.status]);

  async function runCasePost(
    endpoint: string,
    body: Record<string, unknown>,
    okMsg: string,
    errMsg: string,
  ) {
    if (!selectedCase) return;
    setBusy(true);
    try {
      const updated = await apiRequest<ActionCase>(`/api/cases/${selectedCase.id}/${endpoint}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setAllCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setNote("");
      toast.success(okMsg);
      onCasesChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : errMsg);
    } finally {
      setBusy(false);
    }
  }

  function handleRequestRevision() {
    if (!selectedCase) return;
    if (note.trim().length < 5) {
      toast.error("Lütfen revizyon gerekçesini yazın.");
      return;
    }
    void runCasePost(
      "request-revision",
      {
        note,
        action_plan: planDraft !== selectedCase.action_plan ? planDraft : undefined,
        target_rate_pct:
          targetDraft && Number(targetDraft) !== selectedCase.target_rate_pct
            ? Number(targetDraft)
            : undefined,
      },
      "Revizyon talebi şubeye geri gönderildi.",
      "Revizyon gönderilemedi.",
    );
  }

  function handleBranchFeedback() {
    if (note.trim().length < 5) {
      toast.error("Lütfen saha uygulama notunuzu yazın.");
      return;
    }
    void runCasePost(
      "branch-feedback",
      { note },
      "Saha uygulama bildirimi gönderildi.",
      "Bildirim gönderilemedi.",
    );
  }

  async function handleDelete(id: number) {
    setBusy(true);
    try {
      await apiRequest(`/api/cases/${id}`, { method: "DELETE" });
      await loadCases(null);
      toast.success("Aksiyon süreci silindi.");
      onCasesChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Silinemedi.");
    } finally {
      setBusy(false);
    }
  }

  const isGroupManager = user?.role === "group_manager";
  const isBranchManager = user?.role === "branch_manager";
  const canBranchSubmit = Boolean(
    selectedCase &&
      selectedCase.current_step === 2 &&
      (selectedCase.status === "waiting_branch_feedback" ||
        selectedCase.status === "revision_requested"),
  );

  return (
    <div className="space-y-6">
      {/* Open Page Header */}
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <h1 className="text-display-xs font-semibold tracking-tight text-primary">Aksiyonlar</h1>
          <InfoHelp
            title="Kapalı Devre PDCA Takibi"
            text="Her adım yönetici onayıyla ilerler. Uygulama veya etki yetersizse süreç notla birlikte önceki adıma geri gönderilir."
          />
        </div>
        <p className="text-sm text-tertiary">
          3 adımlı kapalı devre saha takip, uygulama ve kapanış süreci
        </p>
      </header>

      {/* Clean Filter Row: Untitled UI Underline Tabs + Search Input Below Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <Tabs
          selectedKey={statusTab}
          onSelectionChange={(k) => setStatusTab(String(k) as StatusTabKey)}
          className="w-auto flex-1"
        >
          <Tabs.List type="underline" size="sm" className="gap-5">
            <Tabs.Item id="all" badge={tabCounts.all > 0 ? tabCounts.all : undefined}>
              Tümü
            </Tabs.Item>
            <Tabs.Item id="active" badge={tabCounts.active > 0 ? tabCounts.active : undefined}>
              Aktif
            </Tabs.Item>
            <Tabs.Item
              id="waiting_manager_approval"
              badge={tabCounts.waiting_manager_approval > 0 ? tabCounts.waiting_manager_approval : undefined}
            >
              Onay Bekleyen
            </Tabs.Item>
            <Tabs.Item id="closed" badge={tabCounts.closed > 0 ? tabCounts.closed : undefined}>
              Tamamlanan
            </Tabs.Item>
          </Tabs.List>
        </Tabs>

        <div className="w-full sm:w-72">
          <Input
            size="sm"
            icon={SearchLg}
            value={caseSearch}
            onChange={setCaseSearch}
            placeholder="Şube, kod veya başlık ara..."
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-error-primary px-4 py-3 text-sm text-error-primary ring-1 ring-error_subtle">
          {error}
        </div>
      )}

      {/* Equal-Height 12-Col Master-Detail Workspace */}
      <div data-tour="actions-workspace" className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left Master Rail (4 cols) */}
        <aside className="flex min-h-[520px] flex-col overflow-hidden rounded-xl bg-primary shadow-xs ring-1 ring-secondary lg:col-span-4">
          <div className="flex items-center justify-between border-b border-secondary bg-secondary_subtle px-4 py-3">
            <span className="text-xs font-semibold text-secondary">Aksiyon Listesi</span>
            <span className="text-xs text-quaternary tabular-nums">
              {filteredCases.length} kayıt
            </span>
          </div>

          <div className="relative min-h-[420px] flex-1">
            <div
              ref={listRef}
              className="max-h-[560px] divide-y divide-secondary overflow-y-auto lg:absolute lg:inset-0 lg:max-h-none"
            >
              {loading && allCases.length === 0 ? (
                <div className="py-12 text-center text-sm text-tertiary">Yükleniyor...</div>
              ) : filteredCases.length === 0 ? (
                <EmptyState
                  icon={CheckDone01}
                  size="sm"
                  title="Aksiyon kaydı yok"
                  description="Seçilen durum veya arama kriterine uygun süreç bulunamadı."
                />
              ) : (
                filteredCases.map((c) => {
                  const meta = STATUS_META[c.status];
                  const active = c.id === selectedCase?.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => setSelectedId(c.id)}
                      className={cx(
                        "relative block w-full cursor-pointer px-4 py-4 text-left transition duration-100 ease-linear",
                        active
                          ? "bg-secondary/85 before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-brand-solid"
                          : "bg-primary hover:bg-primary_hover",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cx(
                            "text-xs font-semibold tabular-nums",
                            active ? "text-primary" : "text-quaternary",
                          )}
                        >
                          {c.case_code}
                        </span>
                        <BadgeWithDot color={meta.color} type="pill-color" size="sm">
                          {meta.label}
                        </BadgeWithDot>
                      </div>
                      <div className="mt-2 line-clamp-2 text-sm font-semibold text-primary">
                        {c.title}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-tertiary tabular-nums">
                        <span className={cx("truncate", active && "font-medium text-secondary")}>
                          {c.branch_name}
                        </span>
                        <span className="shrink-0 font-medium text-quaternary">
                          Adım {c.current_step}/3
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Right Detail Panel (8 cols) */}
        <section className="flex flex-col lg:col-span-8">
          {selectedCase ? (
            <div className="flex flex-1 flex-col space-y-6 rounded-xl bg-primary p-6 shadow-xs ring-1 ring-secondary">
              {/* Case Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-secondary pb-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-tertiary tabular-nums">
                    <span className="font-semibold text-primary">{selectedCase.case_code}</span>
                    <span className="text-quaternary">·</span>
                    <span>{selectedCase.branch_name}</span>
                    <span className="text-quaternary">·</span>
                    <span>{selectedCase.category_label}</span>
                  </div>
                  <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-primary">
                    {selectedCase.title}
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <RootCauseBadge code={selectedCase.root_cause_type} size="sm" />
                    <BadgeWithDot
                      color={STATUS_META[selectedCase.status].color}
                      type="pill-color"
                      size="sm"
                    >
                      {STATUS_META[selectedCase.status].label}
                    </BadgeWithDot>
                  </div>

                  {/* Baseline → Target Bar */}
                  <div className="mt-5 max-w-md space-y-1.5 text-xs tabular-nums">
                    <div className="flex items-center justify-between gap-4 text-tertiary">
                      <span>
                        Baz{" "}
                        <strong className="font-semibold text-primary">
                          %{selectedCase.baseline_rate_pct}
                        </strong>{" "}
                        → Hedef{" "}
                        <strong className="font-semibold text-success-primary">
                          %{selectedCase.target_rate_pct}
                        </strong>
                      </span>
                      <span className="font-semibold text-success-primary">
                        -{Math.max(0, selectedCase.baseline_rate_pct - selectedCase.target_rate_pct).toFixed(1)}p hedef düşüş
                      </span>
                    </div>
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-error-solid/80"
                        style={{ width: `${Math.min(100, selectedCase.baseline_rate_pct)}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-success-solid"
                        style={{ left: `${Math.min(100, selectedCase.target_rate_pct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {isGroupManager && (
                  <Button
                    color="tertiary-destructive"
                    size="sm"
                    iconLeading={Trash01}
                    isDisabled={busy}
                    aria-label="Süreci Sil"
                    onPress={() => void handleDelete(selectedCase.id)}
                  />
                )}
              </div>

              {/* Crisp 3-Step Horizontal Stepper */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {selectedCase.step_definitions.map((s) => {
                  const isDone =
                    selectedCase.status === "closed" || s.step < selectedCase.current_step;
                  const isCurrent =
                    selectedCase.status !== "closed" && s.step === selectedCase.current_step;
                  const isRev = isCurrent && selectedCase.status === "revision_requested";

                  return (
                    <div
                      key={s.step}
                      className={cx(
                        "rounded-xl p-4 ring-1 transition",
                        isDone
                          ? "bg-success-primary ring-utility-green-200"
                          : isRev
                            ? "bg-error-primary ring-error_subtle"
                            : isCurrent
                              ? "bg-secondary_subtle ring-brand"
                              : "bg-secondary_subtle/60 opacity-70 ring-secondary",
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cx(
                            "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                            isDone
                              ? "bg-success-solid text-white"
                              : isRev
                                ? "bg-error-solid text-white"
                                : isCurrent
                                  ? "bg-brand-solid text-primary_on-brand"
                                  : "bg-secondary text-quaternary ring-1 ring-secondary",
                          )}
                        >
                          {isDone ? <Check className="size-3.5 stroke-[2.5px]" /> : s.step}
                        </span>
                        <span className="truncate text-xs font-semibold text-primary">
                          Adım {s.step} · {s.title || STEP_FALLBACKS[s.step]}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-tertiary">{s.owner}</p>
                    </div>
                  );
                })}
              </div>

              {/* Compact Impact Summary Strip + Live Impact Report Modal */}
              {selectedCase.simulation && (
                <SimulationComparisonCard
                  simulation={selectedCase.simulation}
                  branchName={selectedCase.branch_name}
                  categoryLabel={selectedCase.category_label}
                  onRefresh={() => void refreshCaseSilently(selectedCase.id)}
                />
              )}

              {/* Root Cause & Action Plan */}
              <div className="grid grid-cols-1 gap-4 border-t border-secondary pt-5 md:grid-cols-2">
                <div className="rounded-xl bg-secondary_subtle p-4 ring-1 ring-secondary">
                  <div className="text-xs font-semibold text-primary">Kök Neden</div>
                  <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                    {selectedCase.root_cause_summary || "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-secondary_subtle p-4 ring-1 ring-secondary">
                  <div className="text-xs font-semibold text-primary">Aksiyon Planı</div>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-secondary">
                    {selectedCase.action_plan}
                  </p>
                </div>
              </div>

              {/* Role-Based Action Panel */}
              {selectedCase.status !== "closed" && (
                <div className="rounded-xl bg-secondary_subtle p-5 ring-1 ring-secondary">
                  {isGroupManager &&
                    selectedCase.current_step === 3 &&
                    selectedCase.status === "waiting_manager_approval" && (
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                          <CheckCircle className="size-4 text-fg-brand-primary" />
                          <span>Adım 3 · Değerlendirme & Kapanış</span>
                        </div>
                        <TextArea
                          size="sm"
                          rows={3}
                          value={note}
                          onChange={setNote}
                          placeholder="Değerlendirme, kapanış veya revizyon gerekçesi notunuzu yazın..."
                        />
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Button
                            color="primary"
                            size="sm"
                            isLoading={busy}
                            showTextWhileLoading
                            iconLeading={Check}
                            onPress={() =>
                              void runCasePost(
                                "approve",
                                { note },
                                "Aksiyon süreci onaylandı ve kapatıldı.",
                                "Onay başarısız.",
                              )
                            }
                          >
                            Onayla & Süreci Kapat
                          </Button>
                          <Button
                            color="secondary-destructive"
                            size="sm"
                            isDisabled={busy}
                            iconLeading={RefreshCcw01}
                            onPress={handleRequestRevision}
                          >
                            Revizyon İste → Şubeye Gönder
                          </Button>
                        </div>
                      </div>
                    )}

                  {isGroupManager && canBranchSubmit && (
                    <div className="flex items-center gap-2.5 text-sm text-secondary">
                      <Clock className="size-4 shrink-0 text-fg-warning-primary" />
                      <span>
                        <strong className="font-semibold text-primary">
                          {selectedCase.branch_name}
                        </strong>{" "}
                        şube müdürünün saha uygulaması ve geri bildirimi bekleniyor.
                      </span>
                    </div>
                  )}

                  {isBranchManager && canBranchSubmit && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                        {selectedCase.status === "revision_requested" ? (
                          <AlertCircle className="size-4 text-fg-error-primary" />
                        ) : (
                          <MessageChatSquare className="size-4 text-fg-warning-primary" />
                        )}
                        <span>
                          {selectedCase.status === "revision_requested"
                            ? "Revizyon Talebi — Güncel Saha Bildirimi Gönderin"
                            : "Adım 2 · Saha Uygulama Geri Bildirimi"}
                        </span>
                      </div>
                      <TextArea
                        size="sm"
                        rows={3}
                        value={note}
                        onChange={setNote}
                        placeholder="Sahada uyguladığınız adımları ve ilk gözlemlerinizi yazın..."
                      />
                      <Button
                        color="primary"
                        size="sm"
                        isLoading={busy}
                        showTextWhileLoading
                        iconLeading={Send01}
                        onPress={handleBranchFeedback}
                      >
                        Uygulamayı Gönder
                      </Button>
                    </div>
                  )}

                  {isBranchManager && !canBranchSubmit && (
                    <div className="flex items-center gap-2.5 text-sm text-secondary">
                      <Clock className="size-4 shrink-0 text-fg-brand-primary" />
                      <span>Grup müdürü değerlendirmesi bekleniyor.</span>
                    </div>
                  )}
                </div>
              )}

              {/* Chronological Case History Timeline */}
              <div className="border-t border-secondary pt-5">
                <h3 className="mb-4 text-sm font-semibold text-primary">Süreç Geçmişi</h3>
                <ol className="relative space-y-5 border-l border-secondary pl-6">
                  {[...selectedCase.logs].reverse().map((log) => {
                    const dotTone =
                      log.action_type === "revision_requested" || log.action_type === "reopened"
                        ? "bg-error-solid"
                        : log.action_type === "branch_feedback"
                          ? "bg-warning-solid"
                          : log.action_type === "closed" || log.action_type === "approved"
                            ? "bg-success-solid"
                            : "bg-brand-solid";
                    return (
                      <li key={log.id} className="relative">
                        <span
                          className={cx(
                            "absolute top-1.5 -left-[29px] size-2.5 rounded-full ring-4 ring-white dark:ring-neutral-950",
                            dotTone,
                          )}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-primary">
                            Adım {log.step_number} ·{" "}
                            {ACTION_LABELS[log.action_type] ?? log.action_type}
                            <span className="ml-1.5 font-normal text-tertiary">
                              ({log.actor_name})
                            </span>
                          </span>
                          <span className="text-quaternary tabular-nums">
                            {formatDateTime(log.created_at)}
                          </span>
                        </div>
                        {log.note && (
                          <p className="mt-2 rounded-lg bg-secondary_subtle px-3.5 py-2.5 text-sm leading-relaxed text-secondary ring-1 ring-secondary">
                            {log.note}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-xl bg-primary p-8 shadow-xs ring-1 ring-secondary">
              <EmptyState
                icon={CheckDone01}
                title="Bir aksiyon süreci seçin"
                description="Detayları, PDCA adımlarını ve süreç geçmişini görüntülemek için soldaki listeden bir kayıt seçin."
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
