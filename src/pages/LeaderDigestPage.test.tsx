import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { LeaderDigest } from '../lib/leaderDigest';

const rpc = vi.fn();
const from = vi.fn();
vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: (...a: unknown[]) => from(...a),
  },
}));

let authUser: { id: string; role: string } | null = { id: 'leader-1', role: 'site_leader' };
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: authUser }) }));

import LeaderDigestPage from './LeaderDigestPage';

const digest = (over: Partial<LeaderDigest> = {}): LeaderDigest => ({
  org: 'Org One',
  generated_at: '2026-12-07T12:00:00Z',
  counts: { learners: 11, active_14d: 2, slipping: 1, one_and_done: 1, not_started: 1 },
  learners: [
    {
      name: 'Ada Obi', group: 'slipping', active_days: 4, days_quiet: 19, last_active: '2026-11-18T10:00:00Z',
      last_session_line: 'Practised writing a clear image prompt.', last_session_area: 'AI Learning', last_session_at: '2026-11-18T10:00:00Z',
    },
    {
      name: 'Bayo Ade', group: 'one_and_done', active_days: 1, days_quiet: 14, last_active: '2026-11-23T10:00:00Z',
      last_session_line: null, last_session_area: null, last_session_at: null,
    },
    {
      name: 'Chi Eze', group: 'not_started', active_days: 0, days_quiet: null, last_active: null,
      last_session_line: null, last_session_area: null, last_session_at: null,
    },
  ],
  ...over,
});

beforeEach(() => {
  rpc.mockReset();
  from.mockReset();
  authUser = { id: 'leader-1', role: 'site_leader' };
});

describe('LeaderDigestPage', () => {
  it('shows each group with the AI note labelled as AI-written', async () => {
    rpc.mockResolvedValue({ data: digest(), error: null });
    render(<LeaderDigestPage />);
    expect(await screen.findByText('Org One')).toBeInTheDocument();
    expect(screen.getByText(/Were coming back, then went quiet \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/Came once and have not been back \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/Approved but have not started \(1\)/)).toBeInTheDocument();
    expect(screen.getByText('Practised writing a clear image prompt.')).toBeInTheDocument();
    expect(screen.getByText(/AI note, last session \(AI Learning\)/)).toBeInTheDocument();
    expect(screen.getByText('quiet for 19 days · 4 active days')).toBeInTheDocument();
    expect(screen.getByText(/2 of 11 approved learners were active/)).toBeInTheDocument();
  });

  it('asks for the leader\'s own organization only (no org argument)', async () => {
    rpc.mockResolvedValue({ data: digest(), error: null });
    render(<LeaderDigestPage />);
    await screen.findByText('Org One');
    expect(rpc).toHaveBeenCalledWith('get_leader_digest', { p_org: null });
  });

  it('opens an editable draft that uses the learner\'s first name and the note', async () => {
    rpc.mockResolvedValue({ data: digest(), error: null });
    render(<LeaderDigestPage />);
    await screen.findByText('Org One');
    fireEvent.click(screen.getAllByText('Draft a message')[0]);
    const box = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(box.value).toContain('Hi Ada,');
    expect(box.value).toContain('Practised writing a clear image prompt.');
    fireEvent.change(box, { target: { value: 'Hi Ada, edited.' } });
    expect(box.value).toBe('Hi Ada, edited.');
  });

  it('copies the edited message and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    rpc.mockResolvedValue({ data: digest(), error: null });
    render(<LeaderDigestPage />);
    await screen.findByText('Org One');
    fireEvent.click(screen.getAllByText('Draft a message')[0]);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hello Ada' } });
    fireEvent.click(screen.getByText('Copy message'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Hello Ada'));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('says plainly when no one needs a nudge', async () => {
    rpc.mockResolvedValue({ data: digest({ learners: [], counts: { learners: 5, active_14d: 5, slipping: 0, one_and_done: 0, not_started: 0 } }), error: null });
    render(<LeaderDigestPage />);
    expect(await screen.findByText(/No one needs a nudge right now/)).toBeInTheDocument();
  });

  it('explains who the page is for when the database refuses', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'not authorized' } });
    render(<LeaderDigestPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('for leaders, site leaders, teachers and facilitators');
  });

  it('lets a platform administrator choose the organization', async () => {
    authUser = { id: 'admin-1', role: 'platform_administrator' };
    from.mockReturnValue({
      select: () => ({ eq: () => ({ order: () => Promise.resolve({ data: [{ id: 'o1', name: 'Org One' }, { id: 'o2', name: 'Org Two' }] }) }) }),
    });
    rpc.mockResolvedValue({ data: digest(), error: null });
    render(<LeaderDigestPage />);
    await screen.findByText('Org Two', { selector: 'option' });
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('get_leader_digest', { p_org: 'o1' }));
  });
});
