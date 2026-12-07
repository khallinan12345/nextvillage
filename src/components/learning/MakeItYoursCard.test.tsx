import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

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

import MakeItYoursCard from './MakeItYoursCard';
import SelfDirectedMeter from './SelfDirectedMeter';
import { buildPrompt } from '../../lib/makeItYours';

beforeEach(() => { tables = {}; });

describe('MakeItYoursCard', () => {
  it('names the interest and hands the prompt back when picked', () => {
    const prompt = buildPrompt('music', 'creativity')!;
    const onPick = vi.fn();
    render(<MakeItYoursCard prompt={prompt} onPick={onPick} />);
    expect(screen.getByText('Make it yours: your favorite musician')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Make it mine' }));
    expect(onPick).toHaveBeenCalledWith(prompt);
  });
});

describe('SelfDirectedMeter', () => {
  const renderMeter = () =>
    render(<SelfDirectedMeter userId="u1" categories={['AI Learning']} practicePath="/learning/ai" onGo={vi.fn()} />);

  it('invites a learner with no completed activities to make their own', async () => {
    renderMeter();
    expect(await screen.findByText(/at least half of your activities/i)).toBeInTheDocument();
  });

  it('shows how many completed activities are the learner\'s own, and the goal', async () => {
    tables.dashboard = [
      { learning_module_id: 'm1', progress: 'completed' },
      { learning_module_id: 'm2', progress: 'completed' },
      { learning_module_id: 'm3', progress: 'completed' },
    ];
    tables.learning_modules = [{ learning_module_id: 'm1' }];
    renderMeter();
    expect(await screen.findByText('1 of 3 completed activities are your own.')).toBeInTheDocument();
    expect(screen.getByText(/The goal is at least half/)).toBeInTheDocument();
  });

  it('says so once at least half are the learner\'s own', async () => {
    tables.dashboard = [
      { learning_module_id: 'm1', progress: 'completed' },
      { learning_module_id: 'm2', progress: 'completed' },
    ];
    tables.learning_modules = [{ learning_module_id: 'm1' }];
    renderMeter();
    await waitFor(() => expect(screen.getByText(/You have reached the goal/)).toBeInTheDocument());
  });
});
