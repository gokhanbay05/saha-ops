import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  Trash2,
} from 'lucide-react'
import { apiRequest } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import type { ActionCase } from '../../types/api'
import { Card } from '../../components/ui/Card'
import { InfoTooltip } from '../../components/ui/InfoTooltip'

interface ProcessTrackerPageProps {
  initialCaseId?: number | null
  onCasesChanged?: () => void
}

function statusBadge(status: ActionCase['status']) {
  switch (status) {
    case 'waiting_manager_approval':
      return {
        label: 'Yönetici Onayı',
        cls: 'bg-sky-50 text-[#0a4c75] border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900',
      }
    case 'waiting_branch_feedback':
      return {
        label: 'Şube Bekliyor',
        cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900',
      }
    case 'revision_requested':
      return {
        label: 'Revizyon',
        cls: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900',
      }
    case 'closed':
      return {
        label: 'Kapandı',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900',
      }
  }
}

function actionTypeLabel(actionType: string): string {
  switch (actionType) {
    case 'created':
      return 'Başlatıldı'
    case 'approved':
      return 'Onaylandı'
    case 'branch_feedback':
      return 'Şube Bildirimi'
    case 'revision_requested':
      return 'Revizyon İstendi'
    case 'reopened':
      return 'Geri Besleme'
    case 'closed':
      return 'Kapatıldı'
    default:
      return actionType
  }
}

function formatDateTime(iso: string) {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function ProcessTrackerPage({
  initialCaseId = null,
  onCasesChanged,
}: ProcessTrackerPageProps) {
  const { user } = useAuth()
  const [cases, setCases] = useState<ActionCase[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(initialCaseId)
  const [statusFilter, setStatusFilter] = useState('all')
  const [caseSearch, setCaseSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [note, setNote] = useState('')
  const [planDraft, setPlanDraft] = useState('')
  const [targetDraft, setTargetDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)

  async function loadCases(keepSelectionId?: number | null) {
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<{ items: ActionCase[] }>(
        `/api/cases?status=${encodeURIComponent(statusFilter)}`,
      )
      setCases(res.items)
      const desired = keepSelectionId ?? selectedId
      if (desired && res.items.some((c) => c.id === desired)) {
        setSelectedId(desired)
      } else {
        setSelectedId(res.items[0]?.id ?? null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Süreçler yüklenemedi.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCases(initialCaseId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, initialCaseId])

  const filteredCases = useMemo(() => {
    const q = caseSearch.trim().toLocaleLowerCase('tr-TR')
    if (!q) return cases
    return cases.filter(
      (c) =>
        c.branch_name.toLocaleLowerCase('tr-TR').includes(q) ||
        c.title.toLocaleLowerCase('tr-TR').includes(q) ||
        c.case_code.toLocaleLowerCase('tr-TR').includes(q),
    )
  }, [cases, caseSearch])

  const selectedCase = filteredCases.find((c) => c.id === selectedId) ?? filteredCases[0] ?? null

  useEffect(() => {
    if (selectedCase) {
      setPlanDraft(selectedCase.action_plan)
      setTargetDraft(String(selectedCase.target_rate_pct))
      setNote('')
      setFeedbackError(null)
    }
  }, [selectedCase?.id, selectedCase?.current_step, selectedCase?.status])

  async function handleApprove() {
    if (!selectedCase) return
    setBusy(true)
    setFeedbackError(null)
    try {
      const updated = await apiRequest<ActionCase>(`/api/cases/${selectedCase.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          note,
          action_plan: selectedCase.current_step === 2 ? planDraft : undefined,
          target_rate_pct:
            selectedCase.current_step === 2 && targetDraft ? Number(targetDraft) : undefined,
        }),
      })
      setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
      setNote('')
      onCasesChanged?.()
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Onay başarısız.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRequestRevision() {
    if (!selectedCase) return
    if (note.trim().length < 5) {
      setFeedbackError('Lütfen revizyon gerekçesini yazın.')
      return
    }
    setBusy(true)
    setFeedbackError(null)
    try {
      const updated = await apiRequest<ActionCase>(
        `/api/cases/${selectedCase.id}/request-revision`,
        {
          method: 'POST',
          body: JSON.stringify({ note }),
        },
      )
      setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
      setNote('')
      onCasesChanged?.()
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Revizyon gönderilemedi.')
    } finally {
      setBusy(false)
    }
  }

  async function handleBranchFeedback() {
    if (!selectedCase) return
    if (note.trim().length < 5) {
      setFeedbackError('Lütfen saha uygulama notunuzu yazın.')
      return
    }
    setBusy(true)
    setFeedbackError(null)
    try {
      const updated = await apiRequest<ActionCase>(
        `/api/cases/${selectedCase.id}/branch-feedback`,
        {
          method: 'POST',
          body: JSON.stringify({ note }),
        },
      )
      setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
      setNote('')
      onCasesChanged?.()
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Bildirim gönderilemedi.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(id: number) {
    setBusy(true)
    try {
      await apiRequest(`/api/cases/${id}`, { method: 'DELETE' })
      await loadCases(null)
      onCasesChanged?.()
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Silinemedi.')
    } finally {
      setBusy(false)
    }
  }

  const isGroupManager = user?.role === 'group_manager'
  const isBranchManager = user?.role === 'branch_manager'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100 dark:text-white">
            {isBranchManager ? 'Atanan Süreçler' : 'Süreç Takibi & Onaylar'}
          </h1>
          <InfoTooltip
            align="left"
            text="Her adım yönetici onayıyla ilerler. Uygulama veya etki yetersizse süreç notla birlikte önceki adıma geri gönderilir."
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-1 text-xs">
          {[
            { key: 'all', label: 'Tümü' },
            { key: 'waiting_manager_approval', label: 'Onay' },
            { key: 'waiting_branch_feedback', label: 'Şube' },
            { key: 'revision_requested', label: 'Revizyon' },
            { key: 'closed', label: 'Kapalı' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                statusFilter === f.key
                  ? 'bg-[#0a4c75] text-white dark:bg-sky-500 dark:text-zinc-950'
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Searchable Case List (scales to 30+ branches) */}
        <div className="space-y-3 lg:col-span-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={caseSearch}
              onChange={(e) => setCaseSearch(e.target.value)}
              placeholder="Şube, kod veya başlık ara..."
              className="w-full rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-zinc-100 outline-none focus:border-slate-400"
            />
          </div>

          <div className="max-h-[640px] space-y-2.5 overflow-y-auto pr-0.5">
            {loading && cases.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-6 text-center text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                Yükleniyor...
              </div>
            )}

            {!loading && filteredCases.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-6 text-center text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                Kayıt bulunamadı.
              </div>
            )}

            {filteredCases.map((c) => {
              const badge = statusBadge(c.status)
              const active = c.id === selectedCase?.id
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-[#0a4c75] bg-white dark:border-sky-400 dark:bg-zinc-900 shadow-sm ring-1 ring-slate-900/10'
                      : 'border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">{c.case_code}</span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">{c.title}</div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                    <span>{c.branch_name}</span>
                    <span>Adım {c.current_step}/4</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-8">
          {selectedCase ? (
            <div className="space-y-6">
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-zinc-800 pb-4">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                      <strong className="text-slate-700 dark:text-zinc-300 dark:text-zinc-300">{selectedCase.case_code}</strong> ·{' '}
                      {selectedCase.branch_name} · {selectedCase.category_label}
                    </div>
                    <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                      {selectedCase.title}
                    </h2>
                    <div className="mt-1 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                      Baz <strong>%{selectedCase.baseline_rate_pct}</strong> → Hedef{' '}
                      <strong className="text-emerald-700">%{selectedCase.target_rate_pct}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        statusBadge(selectedCase.status).cls
                      }`}
                    >
                      {statusBadge(selectedCase.status).label}
                    </span>
                    {isGroupManager && (
                      <button
                        type="button"
                        onClick={() => handleDelete(selectedCase.id)}
                        title="Süreci Sil"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 4-Step Visual Progress */}
                <div className="py-5">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {selectedCase.step_definitions.map((s) => {
                      const isDone =
                        selectedCase.status === 'closed' || s.step < selectedCase.current_step
                      const isCurrent =
                        selectedCase.status !== 'closed' && s.step === selectedCase.current_step
                      const isRev = isCurrent && selectedCase.status === 'revision_requested'
                      return (
                        <div
                          key={s.step}
                          className={`rounded-xl border p-3 ${
                            isDone
                              ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                              : isRev
                                ? 'border-red-300 bg-red-50/60 dark:border-red-900 dark:bg-red-950/30'
                                : isCurrent
                                  ? 'border-sky-300 bg-sky-50/60 dark:border-sky-800 dark:bg-sky-950/30'
                                  : 'border-slate-200 bg-slate-50/50 dark:border-zinc-800 dark:bg-zinc-950/40 opacity-70'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                                isDone
                                  ? 'bg-emerald-600 text-white'
                                  : isRev
                                    ? 'bg-red-600 text-white'
                                    : isCurrent
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {isDone ? <Check className="h-3 w-3" /> : s.step}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                              Adım {s.step}
                            </span>
                          </div>
                          <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">{s.title}</div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Plan & Root Cause */}
                <div className="grid grid-cols-1 gap-4 border-t border-slate-100 dark:border-zinc-800 pt-4 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-zinc-800 dark:bg-zinc-950/60 p-3.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300 dark:text-zinc-300">Kök Neden</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400 dark:text-zinc-400">
                      {selectedCase.root_cause_summary || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-zinc-800 dark:bg-zinc-950/60 p-3.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300 dark:text-zinc-300">Aksiyon Planı</div>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-zinc-300 dark:text-zinc-300">
                      {selectedCase.action_plan}
                    </p>
                  </div>
                </div>

                {/* Role-Based Approval / Feedback Action Box */}
                {selectedCase.status !== 'closed' && (
                  <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 dark:border-zinc-800 dark:bg-zinc-950/60 p-4">
                    {isGroupManager && selectedCase.status === 'waiting_manager_approval' && (
                      <div className="space-y-3.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                          <CheckCircle2 className="h-4 w-4 text-blue-600" />
                          Adım {selectedCase.current_step} · Yönetici Onayı
                        </div>

                        {selectedCase.current_step === 2 && (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                            <textarea
                              rows={3}
                              value={planDraft}
                              onChange={(e) => setPlanDraft(e.target.value)}
                              className="rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 outline-none focus:border-slate-900 sm:col-span-3"
                            />
                            <input
                              type="number"
                              step="0.5"
                              value={targetDraft}
                              onChange={(e) => setTargetDraft(e.target.value)}
                              className="rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-xs tabular-nums outline-none focus:border-slate-900"
                              placeholder="Hedef %"
                            />
                          </div>
                        )}

                        <textarea
                          rows={2}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Onay veya revizyon notu..."
                          className="w-full rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 outline-none focus:border-slate-900"
                        />

                        {feedbackError && (
                          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                            {feedbackError}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleApprove}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a4c75] hover:bg-[#063554] dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {selectedCase.current_step === 1 && 'Onayla → Adım 2'}
                            {selectedCase.current_step === 2 && 'Planı Onayla & Şubeye İlet'}
                            {selectedCase.current_step === 3 && 'Uygulamayı Onayla → Adım 4'}
                            {selectedCase.current_step === 4 && 'Onayla & Süreci Kapat'}
                          </button>

                          {selectedCase.current_step >= 2 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleRequestRevision}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              {selectedCase.current_step === 4
                                ? 'Adım 2’ye Geri Besle'
                                : 'Revizyon İste'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {isGroupManager &&
                      (selectedCase.status === 'waiting_branch_feedback' ||
                        (selectedCase.status === 'revision_requested' &&
                          selectedCase.current_step === 3)) && (
                        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400 dark:text-zinc-400">
                          <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                          <span>
                            <strong>{selectedCase.branch_name}</strong> şube müdürünün saha geri bildirimi bekleniyor.
                          </span>
                        </div>
                      )}

                    {isGroupManager &&
                      selectedCase.status === 'revision_requested' &&
                      selectedCase.current_step <= 2 && (
                        <div className="space-y-3">
                          <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                            <AlertCircle className="h-4 w-4" />
                            Adım {selectedCase.current_step} Revizyonu
                          </div>
                          {selectedCase.current_step === 2 && (
                            <textarea
                              rows={3}
                              value={planDraft}
                              onChange={(e) => setPlanDraft(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-xs"
                            />
                          )}
                          <textarea
                            rows={2}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Onay notu..."
                            className="w-full rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleApprove}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a4c75] hover:bg-[#063554] dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Onayla ve İlerlet
                          </button>
                        </div>
                      )}

                    {isBranchManager &&
                      selectedCase.current_step === 3 &&
                      (selectedCase.status === 'waiting_branch_feedback' ||
                        selectedCase.status === 'revision_requested') && (
                        <div className="space-y-3">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                            <MessageSquare className="h-4 w-4 text-amber-600" />
                            {selectedCase.status === 'revision_requested'
                              ? 'Revizyon Talebi — Güncel Saha Bildirimi Gönderin'
                              : 'Saha Uygulama Geri Bildirimi'}
                          </div>
                          <textarea
                            rows={3}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Sahada yapılan uygulamayı ve gözlemlerinizi yazın..."
                            className="w-full rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 outline-none focus:border-slate-900"
                          />
                          {feedbackError && (
                            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                              {feedbackError}
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleBranchFeedback}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a4c75] hover:bg-[#063554] dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Bildirimi Gönder
                          </button>
                        </div>
                      )}

                    {isBranchManager &&
                      !(
                        selectedCase.current_step === 3 &&
                        (selectedCase.status === 'waiting_branch_feedback' ||
                          selectedCase.status === 'revision_requested')
                      ) && (
                        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400 dark:text-zinc-400">
                          <Clock className="h-4 w-4 text-blue-600" />
                          Grup müdürü onayı bekleniyor.
                        </div>
                      )}
                  </div>
                )}
              </Card>

              {/* Chronological Audit Timeline */}
              <Card title="Süreç Geçmişi">
                <ol className="relative space-y-4 border-l-2 border-slate-200 dark:border-zinc-800 pl-6">
                  {[...selectedCase.logs].reverse().map((log) => {
                    const dotColor =
                      log.action_type === 'revision_requested' || log.action_type === 'reopened'
                        ? 'bg-red-600'
                        : log.action_type === 'branch_feedback'
                          ? 'bg-amber-500'
                          : log.action_type === 'closed' || log.action_type === 'approved'
                            ? 'bg-emerald-600'
                            : 'bg-slate-900'

                    return (
                      <li key={log.id} className="relative">
                        <span
                          className={`absolute -left-[31px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white dark:ring-zinc-900 ${dotColor}`}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
                            Adım {log.step_number} · {actionTypeLabel(log.action_type)}
                            <span className="ml-1.5 font-normal text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                              ({log.actor_name})
                            </span>
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            {formatDateTime(log.created_at)}
                          </span>
                        </div>
                        {log.note && (
                          <p className="mt-1 rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50 dark:border-zinc-800 dark:bg-zinc-950/60 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:text-zinc-300 dark:text-zinc-300">
                            {log.note}
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ol>
              </Card>
            </div>
          ) : (
            <Card>
              <div className="py-12 text-center text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                Soldan bir süreç seçin.
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
