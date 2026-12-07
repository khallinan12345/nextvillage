import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GRID_STEPS } from '../../lib/coreGrid';

type Rows = Record<string, unknown[]>;
let tables: Rows = {};
const builder = (table: string) => {
  const b: Record<string, unknown> = {};
  const chain = () => b;
  b.select = chain; b.eq = chain; b.in = chain;
  b.then = (resolve: (v: unknown) => unknown) => resolve({ data: tables[table] ?? [], error: null });
  return b;
};
vi.mock('../../lib/supabaseClient', () => ({ supabase: { from: (t: string) => builder(t) } }));

import CoreEvaluationCard from './CoreEvaluationCard';

const ME = 'u1';
// Build a learner who has filled all 20 slots, with a chosen score for every activity.
function fullLearner() {
  const dash: unknown[] = []; const mods: unknown[] = [];
  let n = 0;
  for (const step of Object.values(GRID_STEPS)) {
    for (const c of step.categories) {
      for (const owner of [null, ME]) {
        const id = `m${n++}`;
        mods.push({ learning_module_id: id, category: step.moduleCategory, sub_category: c.subCategory, user_id: owner });
        dash.push({ learning_module_id: id, progress: 'completed', certification_evaluation_score: 3,
          updated_at: `2026-11-${10 + (n % 10)}T10:00:00Z` });
      }
    }
  }
  // Override one category's recent scores to be low (still >= 2 for the slot filler, so add extras).
  return { dash, mods };
}

beforeEach(() => { tables = {}; });

const renderCard = () => render(<MemoryRouter><CoreEvaluationCard userId={ME} /></MemoryRouter>);

describe('CoreEvaluationCard', () => {
  it('shows nothing before the learner is halfway', async () => {
    tables = { dashboard: [], learning_modules: [] };
    const { container } = renderCard();
    await Promise.resolve();
    expect(container.firstChild).toBeNull();
  });

  it('shows a "so far" version from halfway, with unstarted areas offered gently', async () => {
    const { dash, mods } = fullLearner();
    // Keep only AI Learning (the first 10 activities): halfway, Skills not started.
    tables = { dashboard: dash.slice(0, 10), learning_modules: mods.slice(0, 10) };
    renderCard();
    expect(await screen.findByText('How you are growing so far')).toBeTruthy();
    expect(screen.getByText(/You have filled 10 of 20 Core slots/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Start AI Ready Skills' }).getAttribute('href')).toBe('/learning/skills');
    expect(screen.queryByText(/You finished the Core/)).toBeNull();
    expect(screen.queryByText(/Keep practising/)).toBeNull();
  });

  it('shows nothing just under halfway', async () => {
    const { dash, mods } = fullLearner();
    tables = { dashboard: dash.slice(0, 9), learning_modules: mods.slice(0, 9) };
    const { container } = renderCard();
    await Promise.resolve();
    expect(container.firstChild).toBeNull();
  });

  it('celebrates first and has no practice section when every area is Proficient', async () => {
    const { dash, mods } = fullLearner();
    tables = { dashboard: dash, learning_modules: mods };
    renderCard();
    expect(await screen.findByText(/Proficient in every area/)).toBeTruthy();
    expect(screen.queryByText(/Keep practising/)).toBeNull();
  });

  it('encourages and links to practice when a category is still growing', async () => {
    const { dash, mods } = fullLearner();
    // Add two recent weak sessions in Ethics so its latest three are mostly below Proficient.
    const ethics = (mods as { sub_category: string; learning_module_id: string }[])
      .filter(m => m.sub_category === 'AI Ethics & Responsible Use');
    for (const m of ethics) {
      const d = dash.find(r => (r as { learning_module_id: string }).learning_module_id === m.learning_module_id) as Record<string, unknown>;
      d.certification_evaluation_score = 1; d.updated_at = '2026-12-01T10:00:00Z';
    }
    // keep the grid full: a separate old Proficient activity in each Ethics slot
    for (const m of ethics) {
      const id = `${m.learning_module_id}-old`;
      mods.push({ ...(m as object), learning_module_id: id });
      dash.push({ learning_module_id: id, progress: 'completed', certification_evaluation_score: 2, updated_at: '2026-10-01T10:00:00Z' });
    }
    tables = { dashboard: dash, learning_modules: mods };
    renderCard();
    expect(await screen.findByText(/Keep practising. You are getting there./)).toBeTruthy();
    const links = screen.getAllByRole('link', { name: /make one about something you love/i });
    expect(links.some(a => a.getAttribute('href') === '/learning/ai?create=1&category=ai-ethics')).toBe(true);
  });
});
