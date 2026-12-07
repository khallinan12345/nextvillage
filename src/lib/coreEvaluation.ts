// src/lib/coreEvaluation.ts
//
// The end-of-Core check-in. Once a learner has filled every slot of both Core Path grids
// (AI Foundations and AI-Ready Skills), we tell them where they stand in each category and
// point them, kindly, at the areas that still need practice.
//
// Basis (same tests as the depth-guidance section of the personalization strategy doc):
//   - Level for a category looks at the learner's latest three scored activities there, not one
//     lucky session. Proficient = at least half of them scored 2 or more (and at least one did).
//     Strong = Proficient and the average is 2.5 or more.
//   - AI Learning also scores four competencies on every session. A competency whose average is
//     below Proficient is a practice area even if the categories look fine.
//
// Pure functions, no network, so the rules are easy to test. It describes; it never ranks people
// or blocks anything.

import { GRID_STEPS, PROFICIENT, type GridStep, type ModuleRow } from './coreGrid';

export interface EvalRow {
  learning_module_id: string | null;
  progress: string | null;
  certification_evaluation_score: number | null;
  updated_at?: string | null;
  certification_evaluation_UNESCO_1_score?: number | null;
  certification_evaluation_UNESCO_2_score?: number | null;
  certification_evaluation_UNESCO_3_score?: number | null;
  certification_evaluation_UNESCO_4_score?: number | null;
}

export type Level = 'none' | 'developing' | 'proficient' | 'strong';

export interface CategoryLevel {
  label: string;
  pageId: string;
  level: Level;
  /** Average of the latest (up to 3) scored activities; null when there are none. */
  average: number | null;
  count: number;
}

export interface CompetencyLevel {
  label: string;
  /** The category page where this competency is practised. */
  pageId: string;
  average: number | null;
  developing: boolean;
}

export interface StepEvaluation {
  stepId: string;
  title: string;
  categories: CategoryLevel[];
  competencies: CompetencyLevel[];
  /** Areas to keep practising, in the order a learner should see them. */
  practice: { label: string; pageId: string; kind: 'category' | 'competency' }[];
}

export const STEP_TITLES: Record<string, string> = {
  'ai-foundations': 'AI Learning',
  'ai-ready-skills': 'AI Ready Skills',
};

const COMPETENCIES = [
  { key: 'certification_evaluation_UNESCO_1_score', label: 'Understanding how AI works', pageId: 'understanding-ai' },
  { key: 'certification_evaluation_UNESCO_2_score', label: 'Thinking about people and AI', pageId: 'ai-ethics' },
  { key: 'certification_evaluation_UNESCO_3_score', label: 'Using AI tools well', pageId: 'applications' },
  { key: 'certification_evaluation_UNESCO_4_score', label: 'Checking what AI says', pageId: 'evaluating-outputs' },
] as const;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const byNewest = (a: EvalRow, b: EvalRow) =>
  String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? ''));

/** Rows that count as evidence for a step: scored, and completed (Skills: started also counts). */
function scoredRows(step: GridStep, rows: EvalRow[], byId: Map<string, ModuleRow>) {
  return rows
    .filter(r =>
      r.learning_module_id &&
      r.certification_evaluation_score !== null &&
      r.certification_evaluation_score !== undefined &&
      (r.progress === 'completed' || (step.countsInProgress && r.progress === 'started')) &&
      byId.get(r.learning_module_id)?.category === step.moduleCategory)
    .sort(byNewest);
}

function levelOf(scores: number[]): Level {
  if (scores.length === 0) return 'none';
  const proficient = scores.filter(s => s >= PROFICIENT).length;
  if (proficient < 1 || proficient * 2 < scores.length) return 'developing';
  return (mean(scores) as number) >= 2.5 ? 'strong' : 'proficient';
}

export function evaluateStep(step: GridStep, rows: EvalRow[], modules: ModuleRow[]): StepEvaluation {
  const byId = new Map(modules.map(m => [m.learning_module_id, m]));
  const scored = scoredRows(step, rows, byId);

  const categories: CategoryLevel[] = step.categories.map(c => {
    const latest = scored
      .filter(r => byId.get(r.learning_module_id as string)?.sub_category === c.subCategory)
      .slice(0, 3)
      .map(r => Number(r.certification_evaluation_score));
    return { label: c.label, pageId: c.pageId, level: levelOf(latest), average: mean(latest), count: latest.length };
  });

  // Competencies only exist for AI Learning, where every session scores the four UNESCO areas.
  const competencies: CompetencyLevel[] = step.phaseId === 'ai-foundations'
    ? COMPETENCIES.map(comp => {
        const vals = scored
          .slice(0, 12)
          .map(r => r[comp.key])
          .filter((v): v is number => v !== null && v !== undefined)
          .map(Number);
        const average = mean(vals);
        return { label: comp.label, pageId: comp.pageId, average, developing: average !== null && average < PROFICIENT };
      })
    : [];

  const practice: StepEvaluation['practice'] = [];
  for (const c of categories) {
    if (c.level === 'developing') practice.push({ label: c.label, pageId: c.pageId, kind: 'category' });
  }
  for (const c of competencies) {
    if (c.developing) practice.push({ label: c.label, pageId: c.pageId, kind: 'competency' });
  }

  return { stepId: step.phaseId, title: STEP_TITLES[step.phaseId] ?? step.phaseId, categories, competencies, practice };
}

export function evaluateCore(rows: EvalRow[], modules: ModuleRow[]): StepEvaluation[] {
  return Object.values(GRID_STEPS).map(step => evaluateStep(step, rows, modules));
}

export const LEVEL_LABEL: Record<Level, string> = {
  none: 'Not yet',
  developing: 'Growing',
  proficient: 'Proficient',
  strong: 'Strong',
};

/** One warm, plain-language sentence per step. Always starts from what the learner has done. */
export function summaryLine(ev: StepEvaluation): string {
  const strong = ev.categories.filter(c => c.level === 'strong' || c.level === 'proficient');
  if (ev.practice.length === 0) {
    return `You are doing well across ${ev.title}. Every category is at Proficient or better. Keep going and try harder activities.`;
  }
  const names = ev.practice.slice(0, 3).map(p => p.label).join(', ');
  const start = strong.length > 0
    ? `You are already Proficient in ${strong.length} of ${ev.categories.length} ${ev.title} categories.`
    : `You have finished the ${ev.title} activities, and that took real effort.`;
  return `${start} A little more practice in ${names} will help the rest catch up.`;
}
