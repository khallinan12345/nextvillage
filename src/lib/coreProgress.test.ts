import { describe, it, expect, vi } from 'vitest';

vi.mock('./supabaseClient', () => ({ supabase: {} }));

import { doneStepIds, stepHasGrid, CORE_STEPS } from './coreProgress';

describe('doneStepIds', () => {
  it('has five steps and only the first two have grids', () => {
    expect(CORE_STEPS).toHaveLength(5);
    expect(CORE_STEPS.map(s => stepHasGrid(s.id))).toEqual([true, true, false, false, false]);
  });

  it('finishes a grid step by filling its grid, with no certificate', () => {
    expect(doneStepIds([], { 'ai-foundations': true, 'ai-ready-skills': false })).toEqual(['ai-foundations']);
  });

  it('still credits a certificate passed without the grid', () => {
    expect(doneStepIds(['ai_ready_skills_certification'], {})).toEqual(['ai-ready-skills']);
  });

  it('never finishes a later step from a grid, only from its certificate', () => {
    expect(doneStepIds([], { 'vibe-coding': true })).toEqual([]);
    expect(doneStepIds(['vibe_coding_certification'], {})).toEqual(['vibe-coding']);
  });

  it('counts all five when every step is done', () => {
    const certs = CORE_STEPS.map(s => s.certType);
    expect(doneStepIds(certs, {})).toHaveLength(5);
  });
});
