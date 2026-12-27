import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle,
  ChevronDown,
  Database01,
  Plus,
  RefreshCcw01,
  Stars02,
} from "@untitledui/icons";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";
import type {
  AiRecommendationRecord,
  AiRecommendationResponse,
  BranchDiagnosisResponse,
  SimulationRunResponse,
} from "../../types/api";
import { EASE_OUT_FAST } from "../../lib/motion";
import { cx } from "@/utils/cx";
import { Badge, BadgeWithIcon } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { InfoHelp } from "@/components/domain";
import { AiImpactPreviewCard, deriveImpactFromSteps } from "./AiImpactPreviewCard";

interface BranchSolutionTabProps {
  data: BranchDiagnosisResponse;
  isOverview: boolean;
  userRole?: string;
  aiRecord: AiRecommendationRecord | null;
  aiConfigured: boolean;
  onAiSynced: (record: AiRecommendationRecord | null, configured: boolean) => void;
  onSelectCategory: (category: string) => void;
  onCaseCreated: (caseId: number) => void;
}

const AI_PHASES = [
  "Şubenin son dönem şikâyet ve vardiya verileri okunuyor...",
  "Bölgedeki en başarılı şubelerle kıyaslama yapılıyor...",
  "Geçmiş aksiyonların sahadaki sonuçları inceleniyor...",
  "Müşteri yorumlarındaki tekrarlayan sorunlar taranıyor...",
  "Uygulanabilir saha aksiyon adımları hazırlanıyor...",
];

/**
 * Tab 3 of Branch Analysis: unified AI Recommendation + Zero-Slider Live Outcome Forecast +
 * 1-click Action Case creation. Checking/unchecking AI steps recalculates expected impact live.
 */
export function BranchSolutionTab({
  data,
  isOverview,
  userRole,
  aiRecord,
  aiConfigured,
  onAiSynced,
  onSelectCategory,
  onCaseCreated,
}: BranchSolutionTabProps) {
  const { toast } = useToast();
  const isGroupManager = userRole === "group_manager";

  const [aiLoading, setAiLoading] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [managerFocus, setManagerFocus] = useState(aiRecord?.manager_focus || "");
  const [selectedIdxs, setSelectedIdxs] = useState<number[]>([]);
  const [showDetails, setShowDetails] = useState(false);
  const [applied, setApplied] = useState(false);
  const [infusing, setInfusing] = useState(false);

  const [caseTitle, setCaseTitle] = useState(
    `${data.branch.short_name} · ${data.selected_category_label}`,
  );
  const [caseTarget, setCaseTarget] = useState(
    String(Math.max(5, Math.round(data.diagnosis.rate_pct - 10))),
  );
  const [casePlan, setCasePlan] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const streamRef = useRef<number | null>(null);

  const [impactResult, setImpactResult] = useState<SimulationRunResponse | null>(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const impactReqRef = useRef(0);

  useEffect(() => {
    setCaseTitle(`${data.branch.short_name} · ${data.selected_category_label}`);
    setCaseTarget(String(Math.max(5, Math.round(data.diagnosis.rate_pct - 10))));
  }, [data.branch.id, data.branch.short_name, data.selected_category_label, data.diagnosis.rate_pct]);

  useEffect(() => {
    setManagerFocus(aiRecord?.manager_focus || "");
    setSelectedIdxs(aiRecord?.recommendation?.action_steps?.map((_, i) => i) ?? []);
    if (aiRecord?.recommendation?.suggested_target_rate_pct) {
      setCaseTarget(String(aiRecord.recommendation.suggested_target_rate_pct));
    }
    setApplied(false);
    setShowDetails(false);
  }, [aiRecord]);

  useEffect(() => {
    if (!aiLoading) {
      setPhaseIdx(0);
      return;
    }
    const id = window.setInterval(() => setPhaseIdx((i) => (i + 1) % AI_PHASES.length), 2200);
    return () => window.clearInterval(id);
  }, [aiLoading]);

  useEffect(
    () => () => {
      if (streamRef.current) window.clearInterval(streamRef.current);
    },
    [],
  );

  const rec = aiRecord?.recommendation;
  const chosenSteps = useMemo(
    () => (rec?.action_steps ?? []).filter((_, i) => selectedIdxs.includes(i)),
    [rec, selectedIdxs],
  );
  const derivedImpact = useMemo(() => deriveImpactFromSteps(chosenSteps), [chosenSteps]);
  const parsedTarget = useMemo(() => {
    const num = Number(caseTarget);
    return Number.isFinite(num) && num >= 1 && num <= 95 ? num : undefined;
  }, [caseTarget]);

  // Recalculate expected outcome whenever checked AI steps or target rate change (zero sliders)
  useEffect(() => {
    if (isOverview || !rec || chosenSteps.length === 0) {
      setImpactResult(null);
      setImpactLoading(false);
      return;
    }
    const reqId = ++impactReqRef.current;
    setImpactLoading(true);
    const timer = window.setTimeout(() => {
      apiRequest<SimulationRunResponse>("/api/simulation/run", {
        method: "POST",
        body: JSON.stringify({
          branch_id: data.branch.id,
          category: data.selected_category,
          delta_staff: derivedImpact.delta_staff,
          delta_prep_minutes: derivedImpact.delta_prep_minutes,
          checklist_adoption_pct: derivedImpact.checklist_adoption_pct,
          target_rate_pct: parsedTarget,
          iterations: 1000,
          save_run: false,
        }),
      })
        .then((res) => {
          if (reqId === impactReqRef.current) setImpactResult(res);
        })
        .catch(() => {
          if (reqId === impactReqRef.current) setImpactResult(null);
        })
        .finally(() => {
          if (reqId === impactReqRef.current) setImpactLoading(false);
        });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [
    isOverview,
    rec,
    chosenSteps.length,
    data.branch.id,
    data.selected_category,
    derivedImpact.delta_staff,
    derivedImpact.delta_prep_minutes,
    derivedImpact.checklist_adoption_pct,
    parsedTarget,
  ]);

  async function handleGenerateAi(forceRefresh = false) {
    setAiLoading(true);
    setApplied(false);
    try {
      const res = await apiRequest<AiRecommendationResponse>("/api/ai/recommendation", {
        method: "POST",
        body: JSON.stringify({
          branch_id: data.branch.id,
          category: data.selected_category,
          force_refresh: forceRefresh || Boolean(managerFocus.trim()),
          manager_focus: managerFocus.trim(),
        }),
      });
      onAiSynced(res.recommendation_record, res.ai_status.configured);
      toast.success(forceRefresh ? "AI aksiyon önerisi yenilendi." : "AI aksiyon önerisi hazırlandı.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI önerisi üretilemedi.");
    } finally {
      setAiLoading(false);
    }
  }

  const toggleStep = (idx: number) =>
    setSelectedIdxs((p) =>
      p.includes(idx) ? p.filter((i) => i !== idx) : [...p, idx].sort((a, b) => a - b),
    );

  /** Stream selected AI action steps into the case form with refined monochrome infusion. */
  function handleApplyAiToForm() {
    if (!aiRecord || !rec) return;
    const steps = rec.action_steps || [];
    if (steps.length > 0 && chosenSteps.length === 0) {
      toast.warning("Lütfen forma aktarmak için en az bir öneri seçin.");
      return;
    }
    setCaseTitle(rec.suggested_title);
    setCaseTarget(String(rec.suggested_target_rate_pct));
    setApplied(true);
    setInfusing(true);

    const fullText =
      chosenSteps.length > 0
        ? chosenSteps
            .map((s, i) => `${i + 1}) ${s.step_title}: ${s.detail} (${s.owner} · ${s.timeframe})`)
            .join("\n")
        : rec.action_plan_draft || "";

    if (streamRef.current) window.clearInterval(streamRef.current);
    let frame = 0;
    setCasePlan("");
    streamRef.current = window.setInterval(() => {
      frame += 1;
      setCasePlan(fullText.slice(0, Math.ceil((frame / 18) * fullText.length)));
      if (frame >= 18 && streamRef.current) {
        window.clearInterval(streamRef.current);
        streamRef.current = null;
      }
    }, 22);

    toast.success(`${chosenSteps.length} seçili öneri aksiyon formuna aktarıldı.`);
    window.setTimeout(() => setInfusing(false), 1250);
    window.setTimeout(() => setApplied(false), 2400);
  }

  async function handleCreateCase(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      // Automatically persist the active AI impact estimate and attach it to the new case
      let savedRunId: number | undefined;
      if (rec && chosenSteps.length > 0) {
        try {
          const saved = await apiRequest<SimulationRunResponse>("/api/simulation/run", {
            method: "POST",
            body: JSON.stringify({
              branch_id: data.branch.id,
              category: data.selected_category,
              delta_staff: derivedImpact.delta_staff,
              delta_prep_minutes: derivedImpact.delta_prep_minutes,
              checklist_adoption_pct: derivedImpact.checklist_adoption_pct,
              target_rate_pct: parsedTarget,
              iterations: 1000,
              save_run: true,
            }),
          });
          savedRunId = saved.run_id ?? undefined;
        } catch {
          // Non-blocking: case still creates cleanly even if forecast persistence fails
        }
      }

      const created = await apiRequest<{ id: number }>("/api/cases", {
        method: "POST",
        body: JSON.stringify({
          branch_id: data.branch.id,
          category: data.selected_category,
          title: caseTitle,
          root_cause_type: data.diagnosis.kelley_type,
          root_cause_summary: data.diagnosis.summary,
          action_plan: casePlan,
          target_rate_pct: parsedTarget,
          simulation_run_id: savedRunId,
        }),
      });
      setCasePlan("");
      toast.success("Aksiyon süreci başlatıldı ve tahmini etki kayda bağlandı.");
      onCaseCreated(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Süreç başlatılamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  if (isOverview) {
    return (
      <section className="rounded-xl bg-primary p-6 shadow-xs ring-1 ring-secondary">
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary ring-1 ring-secondary">
              <Stars02 className="size-5" />
            </span>
            <div>
              <h2 className="text-md font-semibold text-primary">
                Kategoriye Özel Kök Neden & AI Önerisi
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-tertiary">
                Genel görünümde tüm kategoriler birleştirilir. AI aksiyon planı oluşturmak, tahmini
                etkiyi görmek ve süreç başlatmak için aşağıdan bir sorun kategorisi seçin.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.branch_categories.map((c) => (
              <Button
                key={c.category}
                color={c.status === "anomaly" ? "secondary-destructive" : "secondary"}
                size="sm"
                iconTrailing={ArrowRight}
                onPress={() => onSelectCategory(c.category)}
              >
                {c.short} · %{c.rate_pct.toFixed(1)}
              </Button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const priorityColor =
    rec?.priority_level === "kritik"
      ? "error"
      : rec?.priority_level === "yuksek"
        ? "warning"
        : rec?.priority_level === "orta"
          ? "brand"
          : "gray";
  const allSelected = Boolean(rec) && selectedIdxs.length === (rec?.action_steps.length ?? 0);

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
      {/* Left: AI Action Recommendation Engine */}
      <section data-tour="solution-ai-panel" className="rounded-xl bg-primary p-5 shadow-xs ring-1 ring-secondary xl:col-span-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <h2 className="text-md font-semibold text-primary">AI Aksiyon Önerisi</h2>
            <InfoHelp text="Şubenin performansını, bölge kıyaslamasını, geçmiş aksiyon sonuçlarını ve müşteri yorumlarını analiz ederek uygulanabilir adımlar önerir." />
          </div>
          {aiRecord && (
            <Button
              color="secondary"
              size="xs"
              isDisabled={aiLoading}
              onPress={() => handleGenerateAi(true)}
              iconLeading={
                <RefreshCcw01 className={cx("size-3.5", aiLoading && "animate-spin")} />
              }
            >
              Yenile
            </Button>
          )}
        </div>

        <div className="mb-4 flex items-center gap-2">
          <Input
            size="sm"
            value={managerFocus}
            onChange={(val) => setManagerFocus(val)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !aiLoading && aiConfigured) {
                e.preventDefault();
                handleGenerateAi(true);
              }
            }}
            placeholder="İsteğe bağlı odak veya kısıt yazın (ör. yeni personel bütçemiz yok)..."
            className="flex-1"
          />
          {aiRecord && managerFocus.trim() !== (aiRecord.manager_focus || "") && (
            <Button
              color="primary"
              size="sm"
              isDisabled={aiLoading}
              onPress={() => handleGenerateAi(true)}
            >
              Uygula
            </Button>
          )}
        </div>

        {aiLoading ? (
          <div className="ai-monochrome-frame">
            <div className="relative overflow-hidden rounded-[12px] bg-primary px-6 py-8">
              <div className="flex flex-col items-center text-center">
                <div className="flex size-11 items-center justify-center rounded-xl bg-secondary ring-1 ring-secondary">
                  <Stars02 className="ai-sparkle-alive size-5 text-primary" />
                </div>

                <div className="mt-4 text-sm font-semibold text-primary">
                  {data.branch.short_name} · Saha Verileri Analiz Ediliyor
                </div>

                <div className="mt-1.5 h-5 overflow-hidden">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={phaseIdx}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: "easeOut" }}
                      className="text-xs text-tertiary"
                    >
                      {AI_PHASES[phaseIdx]}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Minimal stepped progress dots */}
                <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
                  {AI_PHASES.map((_, i) => (
                    <span
                      key={i}
                      className={cx(
                        "h-1 rounded-full transition-all duration-300",
                        i === phaseIdx
                          ? "w-6 bg-brand-solid"
                          : i < phaseIdx
                            ? "w-2.5 bg-fg-quaternary"
                            : "w-2 bg-tertiary",
                      )}
                    />
                  ))}
                </div>

                <div className="mt-5 w-full max-w-sm space-y-2">
                  <div className="ai-shimmer-bar h-2 w-full rounded-full bg-secondary" />
                  <div className="ai-shimmer-bar mx-auto h-2 w-4/5 rounded-full bg-secondary" />
                  <div className="ai-shimmer-bar mx-auto h-2 w-3/5 rounded-full bg-secondary" />
                </div>
              </div>
            </div>
          </div>
        ) : aiRecord && rec ? (
          <div className="space-y-4">
            <div className="space-y-2.5 rounded-xl bg-secondary_subtle p-4 ring-1 ring-secondary">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge color={priorityColor} type="pill-color" size="sm">
                  Öncelik: {rec.priority_level}
                </Badge>
                <Badge color="success" type="pill-color" size="sm" className="tabular-nums">
                  30 Gün Hedef: %{rec.suggested_target_rate_pct.toFixed(1)}
                </Badge>
              </div>
              {aiRecord.manager_focus && (
                <div className="rounded-lg bg-primary px-3 py-2 text-xs text-secondary ring-1 ring-secondary">
                  <strong className="font-semibold text-primary">Yönetici Odağı:</strong>{" "}
                  {aiRecord.manager_focus}
                </div>
              )}
              <p className="text-sm leading-relaxed text-secondary">{rec.executive_summary}</p>
            </div>

            <div className="space-y-2">
              {rec.action_steps.length > 1 && (
                <div className="flex items-center justify-between px-0.5 text-xs text-tertiary">
                  <span>
                    Uygulanacak adımları seçin — tahmini etki anlık güncellenir (
                    {selectedIdxs.length}/{rec.action_steps.length})
                  </span>
                  <Button
                    color="link-color"
                    size="xs"
                    onPress={() =>
                      setSelectedIdxs(allSelected ? [] : rec.action_steps.map((_, i) => i))
                    }
                    className="text-xs"
                  >
                    {allSelected ? "Seçimi Temizle" : "Tümünü Seç"}
                  </Button>
                </div>
              )}

              <div className="divide-y divide-secondary overflow-hidden rounded-xl ring-1 ring-secondary">
                {rec.action_steps.map((step, idx) => {
                  const checked = selectedIdxs.includes(idx);
                  return (
                    <div
                      key={idx}
                      className={cx(
                        "bg-primary px-4 py-3 transition-opacity duration-150",
                        !checked && "bg-secondary_subtle opacity-60 hover:opacity-90",
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <Checkbox
                          size="sm"
                          isSelected={checked}
                          onChange={() => toggleStep(idx)}
                          aria-label={`${idx + 1}. ${step.step_title}`}
                          className="mt-0.5"
                        />

                        <div
                          onClick={() => toggleStep(idx)}
                          className="min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-sm font-semibold text-primary">
                              {idx + 1}. {step.step_title}
                            </span>
                            <span className="text-xs text-tertiary">
                              {step.owner} · {step.timeframe}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-secondary">
                            {step.detail}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                color="tertiary"
                size="sm"
                onPress={() => setShowDetails((v) => !v)}
                iconLeading={Database01}
                iconTrailing={
                  <ChevronDown
                    className={cx(
                      "size-4 transition-transform duration-150",
                      showDetails && "rotate-180",
                    )}
                  />
                }
              >
                {showDetails ? "Dayanak Kanıtları Gizle" : "Dayanak Kanıtlar"}
              </Button>

              {isGroupManager && (
                <Button
                  color={applied ? "secondary" : "primary"}
                  size="sm"
                  isDisabled={selectedIdxs.length === 0}
                  onPress={handleApplyAiToForm}
                  iconLeading={applied ? CheckCircle : Stars02}
                  iconTrailing={!applied ? ArrowRight : undefined}
                >
                  {applied
                    ? "Forma Aktarıldı"
                    : `Seçilenleri Forma Aktar (${selectedIdxs.length}/${rec.action_steps.length})`}
                </Button>
              )}
            </div>

            <AnimatePresence initial={false}>
              {showDetails && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={EASE_OUT_FAST}
                  className="overflow-hidden"
                >
                  <div className="space-y-3 rounded-xl bg-secondary_subtle p-4 text-xs ring-1 ring-secondary">
                    {rec.benchmark_insight && (
                      <div>
                        <div className="font-semibold text-primary">Rol Model Kıyaslaması</div>
                        <p className="mt-1 leading-relaxed text-secondary">
                          {rec.benchmark_insight}
                        </p>
                      </div>
                    )}
                    {rec.evidence_highlights.length > 0 && (
                      <div>
                        <div className="font-semibold text-primary">Dayanak Bulgular</div>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-secondary">
                          {rec.evidence_highlights.map((ev, i) => (
                            <li key={i}>{ev}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {aiRecord.tool_trace && aiRecord.tool_trace.length > 0 && (
                      <div className="space-y-2">
                        <div className="font-semibold text-primary">İnceleme Adımları</div>
                        <div className="divide-y divide-secondary overflow-hidden rounded-lg bg-primary ring-1 ring-secondary">
                          {aiRecord.tool_trace.map((tr, i) => (
                            <div key={i} className="px-3 py-2">
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="font-semibold text-primary">
                                  {i + 1}. {tr.label}
                                </span>
                                <code className="text-[11px] text-quaternary">{tr.tool}</code>
                              </div>
                              <div className="mt-0.5 text-tertiary">{tr.summary}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <div className="space-y-3.5 rounded-xl bg-secondary_subtle p-5 ring-1 ring-secondary">
            <div className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Stars02 className="size-4 text-fg-secondary" />
              <span>Veriye Dayalı Saha Aksiyon Önerisi</span>
            </div>
            <p className="text-sm leading-relaxed text-tertiary">
              <strong className="font-semibold text-primary">{data.branch.short_name}</strong>{" "}
              şubesinin geçmiş performansını, bölge kıyaslamasını, saha notlarını ve müşteri
              yorumlarını inceleyerek uygulanabilir adımlar önerir ve olası etkisini hesaplar.
            </p>
            <Button
              color="primary"
              size="md"
              isDisabled={!aiConfigured}
              onPress={() => handleGenerateAi(false)}
              iconLeading={Stars02}
            >
              Analiz Et ve Öneri Üret
            </Button>
          </div>
        )}
      </section>

      {/* Right Column: Live Forecast Preview + Action Case Form */}
      <div data-tour="solution-impact-form" className="space-y-5 xl:col-span-6">
        <AiImpactPreviewCard
          result={impactResult}
          loading={impactLoading}
          hasRecommendation={Boolean(aiRecord && rec)}
          selectedCount={chosenSteps.length}
          totalSteps={rec?.action_steps.length ?? 0}
          baselineRatePct={data.diagnosis.rate_pct}
        />

        <div className={cx(infusing && "ai-form-infuse")}>
          <section className="relative overflow-hidden rounded-xl bg-primary p-5 shadow-xs ring-1 ring-secondary">
            {infusing && <div aria-hidden="true" className="ai-form-infuse-wave z-20" />}

            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-md font-semibold text-primary">Aksiyon Süreci Başlat</h2>
                <InfoHelp text="Başlatılan süreç şube müdürüne iletilir; aksiyon sonrası gelen yeni yorumlarla tahmini ve gerçekleşen etki karşılaştırılır." />
              </div>
              {infusing && (
                <BadgeWithIcon iconLeading={Stars02} color="gray" type="pill-color" size="sm">
                  Plan Aktarılıyor
                </BadgeWithIcon>
              )}
            </div>

            {isGroupManager ? (
              <form onSubmit={handleCreateCase} className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <Input
                    label="Başlık"
                    size="sm"
                    isRequired
                    value={caseTitle}
                    onChange={(val) => setCaseTitle(val)}
                    className="sm:col-span-2"
                  />
                  <Input
                    label="Hedef (%)"
                    size="sm"
                    type="number"
                    inputMode="decimal"
                    value={caseTarget}
                    onChange={(val) => setCaseTarget(val)}
                    inputClassName="tabular-nums"
                  />
                </div>

                <TextArea
                  label="Aksiyon Planı"
                  hint="Şube müdürüne iletilir · Başlatıldığında yukarıdaki tahmini etki otomatik kayda bağlanır"
                  size="sm"
                  rows={6}
                  isRequired
                  value={casePlan}
                  onChange={(val) => setCasePlan(val)}
                  placeholder="Şubede uygulanacak somut adımları yazın veya soldaki seçili AI önerilerini aktarın..."
                />

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    color="primary"
                    size="md"
                    isLoading={submitting}
                    showTextWhileLoading
                    iconLeading={Plus}
                  >
                    {submitting ? "Başlatılıyor..." : "Süreci Başlat"}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex items-start gap-3 rounded-xl bg-secondary_subtle p-4 text-sm text-tertiary ring-1 ring-secondary">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-fg-quaternary" />
                <div>
                  <div className="font-semibold text-primary">Salt Okunur Görünüm</div>
                  <p className="mt-1 leading-relaxed">
                    Aksiyon süreci başlatma yetkisi yalnızca Grup Müdürü rolündedir. AI önerilerini
                    ve seçili adımların tahmini etkisini inceleyebilirsiniz.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
