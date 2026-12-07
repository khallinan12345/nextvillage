import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

type Rows = Record<string, unknown[]>;
let tables: Rows = {};

// A tiny stand-in for the supabase query builder: every filter call returns the builder, and
// awaiting it yields the rows set up for that table.
const builder = (table: string) => {
  const b: Record<string, unknown> = {};
  const chain = () => b;
  b.select = chain;
  b.eq = chain;
  b.in = chain;
  b.then = (resolve: (v: unknown) => unknown) => resolve({ data: tables[table] ?? [], error: null });
  return b;
};

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: (table: string) => builder(table),
    rpc: () => Promise.resolve({ data: tables.journey ?? [], error: null }),
  },
}));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'student' } }) }));

import OnboardingStepsCard from './OnboardingStepsCard';
import { buildSteps, nextDiscoveryDay } from '../../lib/onboardingCurriculum';

const renderCard = () => render(<MemoryRouter><OnboardingStepsCard /></MemoryRouter>);

beforeEach(() => { tables = {}; });

describe('nextDiscoveryDay', () => {
  it('starts at Day 1 and skips finished days', () => {
    expect(nextDiscoveryDay([])).toEqual({ id: 'day-1', number: 1 });
    expect(nextDiscoveryDay(['day-1', 'day-2'])).toEqual({ id: 'day-3', number: 3 });
    expect(nextDiscoveryDay(['day-1', 'day-3'])).toEqual({ id: 'day-2', number: 2 });
  });
  it('is null when all five days are done', () => {
    expect(nextDiscoveryDay(['day-1', 'day-2', 'day-3', 'day-4', 'day-5'])).toBeNull();
  });
});

describe('buildSteps', () => {
  const none = { discoveryDays: [], stepsDone: 0, hasShortlist: false, exploring: false };

  it('names the three steps and says what the learner will do', () => {
    const steps = buildSteps(none);
    expect(steps.map(s => s.title)).toEqual(['AI Discovery', 'Core Curriculum', 'Explore Your Path']);
    expect(steps[0].blurb).toMatch(/Claude/);
    expect(steps[0].blurb).toMatch(/Creative AI/);
  });

  it('links Continue straight to the day the learner is up to', () => {
    const s = buildSteps({ ...none, discoveryDays: ['day-1', 'day-2'] })[0];
    expect(s.ctaLabel).toBe('Continue with Day 3');
    expect(s.ctaPath).toBe('/tutorials/ai-discovery-camp?day=day-3');
    expect(s.progress).toEqual({ done: 2, total: 5, label: 'days done' });
  });

  it('offers a plain start and a plain revisit with no day parameter', () => {
    expect(buildSteps(none)[0]).toMatchObject({ ctaLabel: 'Start Day 1', ctaPath: '/tutorials/ai-discovery-camp' });
    const done = buildSteps({ ...none, discoveryDays: ['day-1', 'day-2', 'day-3', 'day-4', 'day-5'] })[0];
    expect(done).toMatchObject({ done: true, ctaLabel: 'Revisit AI Discovery', ctaPath: '/tutorials/ai-discovery-camp' });
  });

  it('counts steps done for the Core Curriculum', () => {
    const core = buildSteps({ ...none, stepsDone: 2 })[1];
    expect(core.progress).toEqual({ done: 2, total: 5, label: 'steps done' });
    expect(core.ctaLabel).toBe('Continue the Core Curriculum');
    expect(buildSteps({ ...none, stepsDone: 5 })[1].done).toBe(true);
  });
});

describe('OnboardingStepsCard', () => {
  it('highlights Discovery as the next step for a brand-new learner', async () => {
    renderCard();
    expect(await screen.findByRole('heading', { name: /your curriculum/i })).toBeInTheDocument();
    expect(screen.getByTestId('curriculum-step-discovery')).toHaveAttribute('data-next', 'true');
    expect(screen.getByTestId('curriculum-step-core')).toHaveAttribute('data-next', 'false');
    expect(screen.getByText(/do the highlighted step next/i)).toBeInTheDocument();
    expect(screen.getByText(/ask your mentor/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start Day 1' })).toHaveAttribute('href', '/tutorials/ai-discovery-camp');
  });

  it('moves the highlight to the Core Curriculum once Discovery is finished, crediting passed exams', async () => {
    tables.tutorial_progress = [
      { track: 'ai-discovery-camp', completed_steps: ['day-1', 'day-2', 'day-3', 'day-4', 'day-5'] },
    ];
    renderCard();
    await waitFor(() => expect(screen.getByTestId('curriculum-step-core')).toHaveAttribute('data-next', 'true'));
    expect(screen.getByTestId('curriculum-step-discovery')).toHaveAttribute('data-next', 'false');
    expect(screen.getByText('0 of 5 steps done')).toBeInTheDocument();
  });

  it('credits a certificate passed without ever opening the Core Path page', async () => {
    tables.tutorial_progress = [
      { track: 'ai-discovery-camp', completed_steps: ['day-1', 'day-2', 'day-3', 'day-4', 'day-5'] },
    ];
    tables.evaluations = [
      { activity_type: 'ai_learning_certification', overall_score: 3 },
      { activity_type: 'ai_ready_skills_certification', overall_score: 1 }, // below Proficient: not counted
    ];
    renderCard();
    expect(await screen.findByText('1 of 5 steps done')).toBeInTheDocument();
  });

  it('shrinks to a short checklist once Discovery is done and a first certificate is earned', async () => {
    tables.tutorial_progress = [
      { track: 'ai-discovery-camp', completed_steps: ['day-1', 'day-2', 'day-3', 'day-4', 'day-5'] },
    ];
    tables.evaluations = [{ activity_type: 'ai_learning_certification', overall_score: 2 }];
    renderCard();
    await screen.findByRole('heading', { name: /your curriculum/i });
    expect(screen.queryByText(/ask your mentor/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/do the highlighted step next/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/learn to give ai clear instructions/i)).not.toBeInTheDocument();
  });
  it('credits a filled grid as a finished step, with no certificate', async () => {
    tables.tutorial_progress = [
      { track: 'ai-discovery-camp', completed_steps: ['day-1', 'day-2', 'day-3', 'day-4', 'day-5'] },
    ];
    const dash: unknown[] = []; const mods: unknown[] = [];
    let n = 0;
    for (const sub of [
      'Understanding AI: Core Concepts & Capabilities', 'Prompt Engineering: Effective AI Communication',
      'Evaluating AI Outputs: Critical Analysis', 'AI Ethics & Responsible Use', 'Applications',
    ]) {
      for (const owner of [null, 'u1']) {
        const id = `m${n++}`;
        mods.push({ learning_module_id: id, category: 'AI Proficiency', sub_category: sub, user_id: owner });
        dash.push({ learning_module_id: id, progress: 'completed', certification_evaluation_score: 2 });
      }
    }
    tables.dashboard = dash;
    tables.learning_modules = mods;
    renderCard();
    expect(await screen.findByText('1 of 5 steps done')).toBeInTheDocument();
  });
});
