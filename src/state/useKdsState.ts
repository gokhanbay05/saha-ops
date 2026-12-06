import { useState, useEffect, useCallback } from 'react';
import rawBundle from '../data/kds_bundle.json';
import type {
  DiagnosisItem,
  KanbanCard,
  KanbanStatus,
  KdsBundle,
  PlatformId,
  ScreenId,
  TopAction,
} from '../types/kds';
import { PLAIN_KELLEY_LABEL } from '../types/kds';

const bundle = rawBundle as unknown as KdsBundle;
const STORAGE_KANBAN = 'qsr_kds_tasks_v2';

function buildInitialTasks(): KanbanCard[] {
  const firstDiag = bundle.diagnoses[0];
  const secondDiag =
    bundle.diagnoses.find((d) => d.kelley_type === 'merkez_tedarik') ??
    bundle.diagnoses[1];
  const cards: KanbanCard[] = [];

  if (firstDiag && firstDiag.top3_actions[0]) {
    const a = firstDiag.top3_actions[0];
    cards.push({
      id: 'TASK-SEED-1',
      diagnosis_id: firstDiag.diagnosis_id,
      action_id: a.action_id,
      title: a.title,
      short_label: a.short_label,
      branch_name: firstDiag.branch_name,
      short_branch: firstDiag.short_branch,
      category: firstDiag.category,
      category_label: firstDiag.category_label,
      kelley_type: firstDiag.kelley_type,
      department: PLAIN_KELLEY_LABEL[firstDiag.kelley_type].owner,
      source_citation: a.source_citation,
      implementation_horizon: a.implementation_horizon,
      baseline_complaint_rate: firstDiag.complaint_rate_pct,
      status: 'in_progress',
      created_at: '2026-11-20',
    });
  }

  if (secondDiag && secondDiag.top3_actions[0]) {
    const a = secondDiag.top3_actions[0];
    cards.push({
      id: 'TASK-SEED-2',
      diagnosis_id: secondDiag.diagnosis_id,
      action_id: a.action_id,
      title: a.title,
      short_label: a.short_label,
      branch_name: secondDiag.branch_name,
      short_branch: secondDiag.short_branch,
      category: secondDiag.category,
      category_label: secondDiag.category_label,
      kelley_type: secondDiag.kelley_type,
      department: PLAIN_KELLEY_LABEL[secondDiag.kelley_type].owner,
      source_citation: a.source_citation,
      implementation_horizon: a.implementation_horizon,
      baseline_complaint_rate: secondDiag.complaint_rate_pct,
      status: 'todo',
      created_at: '2026-11-21',
    });
  }

  return cards;
}

export function useKdsState() {
  const [screen, setScreen] = useState<ScreenId>('genel');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>(
    'all',
  );
  const [selectedDiagnosisId, setSelectedDiagnosisId] = useState<string>(
    bundle.diagnoses[0]?.diagnosis_id ?? '',
  );

  const [tasks, setTasks] = useState<KanbanCard[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KANBAN);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return buildInitialTasks();
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KANBAN, JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  const openDiagnosis = useCallback((branchName: string, category: string) => {
    const match = bundle.diagnoses.find(
      (d) => d.branch_name === branchName && d.category === category,
    );
    if (match) {
      setSelectedDiagnosisId(match.diagnosis_id);
      setScreen('incele');
    }
  }, []);

  const assignAction = useCallback(
    (
      diagnosis: DiagnosisItem,
      action: TopAction,
    ): { added: boolean; cardId: string } => {
      const existing = tasks.find(
        (c) =>
          c.diagnosis_id === diagnosis.diagnosis_id &&
          c.action_id === action.action_id,
      );
      if (existing) {
        return { added: false, cardId: existing.id };
      }
      const newCard: KanbanCard = {
        id: `TASK-${Date.now().toString(36).toUpperCase()}`,
        diagnosis_id: diagnosis.diagnosis_id,
        action_id: action.action_id,
        title: action.title,
        short_label: action.short_label,
        branch_name: diagnosis.branch_name,
        short_branch: diagnosis.short_branch,
        category: diagnosis.category,
        category_label: diagnosis.category_label,
        kelley_type: diagnosis.kelley_type,
        department: PLAIN_KELLEY_LABEL[diagnosis.kelley_type].owner,
        source_citation: action.source_citation,
        implementation_horizon: action.implementation_horizon,
        baseline_complaint_rate: diagnosis.complaint_rate_pct,
        status: 'todo',
        created_at: new Date().toISOString().slice(0, 10),
      };
      setTasks((prev) => [newCard, ...prev]);
      return { added: true, cardId: newCard.id };
    },
    [tasks],
  );

  const moveTask = useCallback((cardId: string, nextStatus: KanbanStatus) => {
    setTasks((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, status: nextStatus } : c)),
    );
  }, []);

  const removeTask = useCallback((cardId: string) => {
    setTasks((prev) => prev.filter((c) => c.id !== cardId));
  }, []);

  const resetTasks = useCallback(() => {
    setTasks(buildInitialTasks());
  }, []);

  return {
    bundle,
    screen,
    setScreen,
    branchFilter,
    setBranchFilter,
    platformFilter,
    setPlatformFilter,
    selectedDiagnosisId,
    setSelectedDiagnosisId,
    tasks,
    openDiagnosis,
    assignAction,
    moveTask,
    removeTask,
    resetTasks,
  };
}
