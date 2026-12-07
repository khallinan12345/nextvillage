// src/lib/coreProgress.ts
//
// Where a learner stands in the Core Curriculum (the five steps of the Core Path).
//
// A step is DONE when:
//   - AI Foundations / AI-Ready Skills: every slot of that step's grid is filled (see coreGrid.ts),
//     OR the learner has already passed that step's certification. The certificate is optional here:
//     it never gates these two steps, but it is still honoured for people who earned it.
//   - Vibe Coding, Web Development, Full-Stack: the step's certification is passed (Proficient or better).
//
// The Core Path page, the Dashboard's curriculum card and the Dashboard itself all read this one
// definition, so they cannot disagree.

import { supabase } from './supabaseClient';
import {
  GRID_STEPS, PROFICIENT, buildGridProgress, type DashboardRow, type ModuleRow,
} from './coreGrid';

/** The five Core steps in order, with the certification each one has. */
export const CORE_STEPS = [
  { id: 'ai-foundations', certType: 'ai_learning_certification' },
  { id: 'ai-ready-skills', certType: 'ai_ready_skills_certification' },
  { id: 'vibe-coding', certType: 'vibe_coding_certification' },
  { id: 'web-development', certType: 'web_dev_certification' },
  { id: 'capstone', certType: 'full_stack_certification' },
] as const;

export type CoreStepId = (typeof CORE_STEPS)[number]['id'];

/** A step's certification gates it unless the step has an activity grid. */
export const stepHasGrid = (id: string): boolean => id in GRID_STEPS;

/** Pure: which step ids are done, given passed certificate types and which grids are full. */
export function doneStepIds(passedCertTypes: Iterable<string>, gridsFull: Record<string, boolean>): CoreStepId[] {
  const passed = new Set(passedCertTypes);
  return CORE_STEPS
    .filter(s => passed.has(s.certType) || (stepHasGrid(s.id) && gridsFull[s.id] === true))
    .map(s => s.id);
}

/** A learner with fewer started-or-completed activities than this is "new" (see isNewLearner). */
export const NEW_LEARNER_ACTIVITIES = 10;

/**
 * New learners get the quiet Dashboard: only the curriculum and progress through it. A learner stops
 * being new when they have finished the Core Curriculum or have tried NEW_LEARNER_ACTIVITIES or more
 * activities, so established learners keep the full Dashboard.
 */
export function isNewLearner(stepsDone: number, activityCount: number): boolean {
  return stepsDone < CORE_STEPS.length && activityCount < NEW_LEARNER_ACTIVITIES;
}

/** Loads the learner's activity rows: which step grids are full, and how many activities they have tried. */
async function loadGrids(userId: string): Promise<{ gridsFull: Record<string, boolean>; activityCount: number }> {
  const { data: rows } = await supabase
    .from('dashboard')
    .select('learning_module_id, progress, certification_evaluation_score')
    .eq('user_id', userId)
    .in('progress', ['started', 'completed']);
  const dashboardRows = (rows ?? []) as DashboardRow[];
  const ids = Array.from(new Set(dashboardRows.map(r => r.learning_module_id).filter(Boolean))) as string[];
  let modules: ModuleRow[] = [];
  if (ids.length > 0) {
    const { data: mods } = await supabase
      .from('learning_modules')
      .select('learning_module_id, category, sub_category, user_id')
      .in('learning_module_id', ids);
    modules = (mods ?? []) as ModuleRow[];
  }
  const gridsFull: Record<string, boolean> = {};
  for (const step of Object.values(GRID_STEPS)) {
    gridsFull[step.phaseId] = buildGridProgress(step, userId, dashboardRows, modules).complete;
  }
  return { gridsFull, activityCount: dashboardRows.length };
}

/** Which step grids are full. */
export async function fetchGridsFull(userId: string): Promise<Record<string, boolean>> {
  return (await loadGrids(userId)).gridsFull;
}

/** Loads certification evaluations and returns the types passed at Proficient or better. */
export async function fetchPassedCerts(userId: string): Promise<string[]> {
  const { data } = await supabase
    .from('evaluations')
    .select('activity_type, overall_score')
    .eq('user_id', userId)
    .in('activity_type', CORE_STEPS.map(s => s.certType));
  return (data ?? [])
    .filter(r => Number(r.overall_score) >= PROFICIENT)
    .map(r => r.activity_type as string);
}

/** Which Core steps are done. */
export async function fetchCoreSteps(userId: string): Promise<CoreStepId[]> {
  const [certs, grids] = await Promise.all([fetchPassedCerts(userId), fetchGridsFull(userId)]);
  return doneStepIds(certs, grids);
}

/** What the Dashboard needs to decide whether this learner is new. */
export async function fetchNewLearner(userId: string): Promise<boolean> {
  const [certs, { gridsFull, activityCount }] = await Promise.all([fetchPassedCerts(userId), loadGrids(userId)]);
  return isNewLearner(doneStepIds(certs, gridsFull).length, activityCount);
}
