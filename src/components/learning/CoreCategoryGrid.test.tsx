import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

type Rows = Record<string, unknown[]>;
let tables: Rows = {};
const builder = (table: string) => {
  const b: Record<string, unknown> = {};
  const chain = () => b;
  b.select = chain;
  b.eq = chain;
  b.in = chain;
  b.then = (resolve: (v: unknown) => unknown) => resolve({ data: tables[table] ?? [], error: null });
  return b;
};
vi.mock('../../lib/supabaseClient', () => ({ supabase: { from: (t: string) => builder(t) } }));

import CoreCategoryGrid from './CoreCategoryGrid';
import { GRID_STEPS, buildGridProgress } from '../../lib/coreGrid';

const step = GRID_STEPS['ai-foundations'];
const ME = 'u1';
const UND = 'Understanding AI: Core Concepts & Capabilities';
const ETH = 'AI Ethics & Responsible Use';

const mod = (id: string, sub: string, owner: string | null, category = 'AI Proficiency') =>
  ({ learning_module_id: id, category, sub_category: sub, user_id: owner });
const done = (id: string, score: number | null, progress = 'completed') =>
  ({ learning_module_id: id, progress, certification_evaluation_score: score });

beforeEach(() => { tables = {}; });

describe('buildGridProgress', () => {
  it('has five categories with two slots each', () => {
    const g = buildGridProgress(step, ME, [], []);
    expect(g.rows).toHaveLength(5);
    expect(g.total).toBe(10);
    expect(g.filled).toBe(0);
    expect(g.complete).toBe(false);
    expect(GRID_STEPS['ai-ready-skills'].categories.map(c => c.label)).toEqual(
      ['Critical Thinking', 'Creativity', 'Problem-Solving', 'Digital Fluency', 'Communication'],
    );
  });

  it('fills the ready-made slot and the own slot separately', () => {
    const g = buildGridProgress(step, ME,
      [done('a', 3), done('b', 2), done('c', 3)],
      [mod('a', UND, null), mod('b', UND, ME), mod('c', ETH, null)]);
    const und = g.rows.find(r => r.category.subCategory === UND)!;
    const eth = g.rows.find(r => r.category.subCategory === ETH)!;
    expect(und).toMatchObject({ fixedDone: true, ownDone: true });
    expect(eth).toMatchObject({ fixedDone: true, ownDone: false });
    expect(g.filled).toBe(3);
  });

  it('needs Proficient: a session that ended below 2, or not completed, does not count', () => {
    const g = buildGridProgress(step, ME,
      [done('a', 1), done('b', 3, 'started'), done('c', null)],
      [mod('a', UND, null), mod('b', UND, ME), mod('c', ETH, null)]);
    expect(g.filled).toBe(0);
  });

  it('for Skills, a started activity scoring 2 or more fills a slot, but 1 does not', () => {
    const skills = GRID_STEPS['ai-ready-skills'];
    const CT = 'Critical Thinking';
    const g = buildGridProgress(skills, ME,
      [done('a', 2, 'started'), done('b', 1, 'started'), done('c', 3)],
      [mod('a', CT, null, 'Skills'), mod('b', CT, ME, 'Skills'), mod('c', 'Creativity', null, 'Skills')]);
    expect(g.rows.find(r => r.category.subCategory === CT)).toMatchObject({ fixedDone: true, ownDone: false });
    expect(g.filled).toBe(2);
  });

  it('ignores another learner\'s module and modules from another step\'s library', () => {
    const g = buildGridProgress(step, ME,
      [done('a', 3), done('b', 3)],
      [mod('a', UND, 'someone-else'), mod('b', UND, null, 'Skills')]);
    expect(g.filled).toBe(0);
  });

  it('is complete when all ten slots are filled', () => {
    const rows: ReturnType<typeof done>[] = [];
    const mods: ReturnType<typeof mod>[] = [];
    step.categories.forEach((c, i) => {
      rows.push(done(`f${i}`, 2), done(`o${i}`, 3));
      mods.push(mod(`f${i}`, c.subCategory, null), mod(`o${i}`, c.subCategory, ME));
    });
    expect(buildGridProgress(step, ME, rows, mods)).toMatchObject({ filled: 10, total: 10, complete: true });
  });
});

describe('CoreCategoryGrid', () => {
  const renderGrid = (onGo = vi.fn()) =>
    render(<CoreCategoryGrid userId={ME} step={step} practicePath="/learning/ai" onGo={onGo} />);

  it('shows every category with two slots and how many are filled', async () => {
    tables.dashboard = [done('a', 3)];
    tables.learning_modules = [mod('a', UND, null)];
    renderGrid();
    expect(await screen.findByText('1 of 10')).toBeInTheDocument();
    expect(screen.getByText('Understanding AI')).toBeInTheDocument();
    expect(screen.getByText('AI Ethics & Responsible Use')).toBeInTheDocument();
    expect(screen.getByLabelText('Understanding AI ready-made: done')).toBeInTheDocument();
  });

  it('sends the learner to start an own activity in the right category', async () => {
    const onGo = vi.fn();
    renderGrid(onGo);
    await screen.findByText('0 of 10');
    fireEvent.click(screen.getAllByRole('button', { name: 'Make it yours' })[2]);
    expect(onGo).toHaveBeenCalledWith('/learning/ai?create=1&category=evaluating-outputs');
  });
});
