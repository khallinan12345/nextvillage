// src/lib/coreGrid.ts
//
// The Core Path's "two slots per category" grid for the two steps that have a library of
// ready-made activities: AI Foundations (AI Learning) and AI-Ready Skills.
//
// Each step has five categories. Each category has two slots:
//   - a ready-made one: the learner completes a fixed activity from the library, and
//   - their own: the learner builds an activity around something they care about and completes it.
// A slot is filled by an activity scored Proficient (2 of 3) or better. "Completed" alone is not
// enough: in AI Learning a session can end without the learner reaching Proficient, so AI Learning
// slots need a completed activity. AI-Ready Skills only marks a session completed when EVERY rubric
// dimension scores 3, so there a started activity whose lowest dimension is already Proficient also
// counts (see `countsInProgress`).
//
// This is a first stage. It shows learners what to do and where they stand; it does not lock the
// certification. Deeper work after the Core Path is guided by evidence (see the depth-guidance
// section of the personalization strategy doc).

export const PROFICIENT = 2;

export interface GridCategory {
  /** Matches learning_modules.sub_category. */
  subCategory: string;
  /** Short name shown in the grid. */
  label: string;
  /** The practice page's own id for this category (used to open Create Your Own on it). */
  pageId: string;
}

export interface GridStep {
  /** The Core Path phase id this grid belongs to. */
  phaseId: string;
  /** learning_modules.category for this step's library. */
  moduleCategory: string;
  /**
   * True when the step's own completion rule is stricter than Proficient (Skills needs all-3s), so a
   * started activity scoring Proficient or better also fills a slot.
   */
  countsInProgress?: boolean;
  categories: GridCategory[];
}

export const GRID_STEPS: Record<string, GridStep> = {
  'ai-foundations': {
    phaseId: 'ai-foundations',
    moduleCategory: 'AI Proficiency',
    categories: [
      { subCategory: 'Understanding AI: Core Concepts & Capabilities', label: 'Understanding AI', pageId: 'understanding-ai' },
      { subCategory: 'Prompt Engineering: Effective AI Communication', label: 'Prompt Engineering', pageId: 'prompt-engineering' },
      { subCategory: 'Evaluating AI Outputs: Critical Analysis', label: 'Evaluating AI Outputs', pageId: 'evaluating-outputs' },
      { subCategory: 'AI Ethics & Responsible Use', label: 'AI Ethics & Responsible Use', pageId: 'ai-ethics' },
      { subCategory: 'Applications', label: 'Applications', pageId: 'applications' },
    ],
  },
  'ai-ready-skills': {
    phaseId: 'ai-ready-skills',
    moduleCategory: 'Skills',
    countsInProgress: true,
    categories: [
      { subCategory: 'Critical Thinking', label: 'Critical Thinking', pageId: 'critical-thinking' },
      { subCategory: 'Creativity', label: 'Creativity', pageId: 'creativity' },
      { subCategory: 'Problem-Solving', label: 'Problem-Solving', pageId: 'problem-solving' },
      { subCategory: 'Digital Fluency', label: 'Digital Fluency', pageId: 'digital-fluency' },
      { subCategory: 'Communication', label: 'Communication', pageId: 'communication' },
    ],
  },
};

export interface DashboardRow {
  learning_module_id: string | null;
  progress: string | null;
  certification_evaluation_score: number | null;
}

export interface ModuleRow {
  learning_module_id: string;
  category: string | null;
  sub_category: string | null;
  /** Who created the module; null for ready-made library modules. */
  user_id: string | null;
}

export interface CategoryProgress {
  category: GridCategory;
  fixedDone: boolean;
  ownDone: boolean;
}

export interface GridProgress {
  rows: CategoryProgress[];
  /** Slots filled, out of 2 per category. */
  filled: number;
  total: number;
  complete: boolean;
}

/** Works out which slots a learner has filled. Pure, so it is easy to test. */
export function buildGridProgress(
  step: GridStep,
  userId: string,
  dashboardRows: DashboardRow[],
  modules: ModuleRow[],
): GridProgress {
  const byId = new Map(modules.map(m => [m.learning_module_id, m]));
  const done = dashboardRows.filter(
    r =>
      (r.progress === 'completed' || (step.countsInProgress && r.progress === 'started')) &&
      r.learning_module_id &&
      Number(r.certification_evaluation_score) >= PROFICIENT,
  );

  const rows: CategoryProgress[] = step.categories.map(category => {
    let fixedDone = false;
    let ownDone = false;
    for (const r of done) {
      const m = byId.get(r.learning_module_id as string);
      if (!m || m.category !== step.moduleCategory || m.sub_category !== category.subCategory) continue;
      if (m.user_id === userId) ownDone = true;
      else if (m.user_id === null) fixedDone = true;
    }
    return { category, fixedDone, ownDone };
  });

  const filled = rows.reduce((n, r) => n + (r.fixedDone ? 1 : 0) + (r.ownDone ? 1 : 0), 0);
  const total = rows.length * 2;
  return { rows, filled, total, complete: filled === total };
}
