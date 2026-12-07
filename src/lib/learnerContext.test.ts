import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  buildLearnerContextBlock,
  withLearnerNotes,
  contextFromRows,
  describeAge,
  fetchLearnerContext,
  EMPTY_LEARNER_CONTEXT,
  LearnerContext,
} from './learnerContext';

vi.mock('./supabaseClient', () => {
  const state = {
    baseline: null as any,
    memory: null as any,
    throwOn: null as null | string,
  };
  return {
    supabase: {
      from: vi.fn((table: string) => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(() => {
              if (state.throwOn === table) return Promise.reject(new Error('boom'));
              return Promise.resolve({ data: table === 'learner_ai_memory' ? state.memory : state.baseline, error: null });
            }),
          })),
        })),
      })),
    },
    __state: state,
  };
});

import * as supabaseModule from './supabaseClient';
const state = (supabaseModule as any).__state;

const NOW = new Date('2026-12-10T12:00:00Z');

const measured = (over: Partial<LearnerContext> = {}): LearnerContext => ({
  ...EMPTY_LEARNER_CONTEXT,
  levelSource: 'measured',
  sessionsMeasured: 3,
  ...over,
});

describe('describeAge', () => {
  it('speaks in plain days and weeks', () => {
    expect(describeAge('2026-12-10T08:00:00Z', NOW)).toEqual({ text: 'earlier today', days: 0 });
    expect(describeAge('2026-12-09T08:00:00Z', NOW)!.text).toBe('yesterday');
    expect(describeAge('2026-12-05T12:00:00Z', NOW)!.text).toBe('5 days ago');
    expect(describeAge('2026-11-12T12:00:00Z', NOW)!.text).toBe('about 4 weeks ago');
  });

  it('returns null for a missing or bad date', () => {
    expect(describeAge(null, NOW)).toBeNull();
    expect(describeAge('not a date', NOW)).toBeNull();
  });
});

describe('contextFromRows', () => {
  it('falls back to the seed defaults when there is no row', () => {
    expect(contextFromRows(null, null)).toEqual(EMPTY_LEARNER_CONTEXT);
  });

  it('reads measured state and trims text', () => {
    const ctx = contextFromRows(
      {
        communication_level: 2,
        level_source: 'measured',
        sessions_measured: 4,
        typical_reply_words: '9.5',
        last_session_summary: '  Worked on prompts. ',
        last_session_area: 'AI Learning',
        last_session_at: '2026-12-08T10:00:00Z',
        next_step: ' Try a longer prompt ',
      },
      '  Likes farming and football.  ',
    );
    expect(ctx.level).toBe(2);
    expect(ctx.levelSource).toBe('measured');
    expect(ctx.typicalReplyWords).toBe(9.5);
    expect(ctx.lastSummary).toBe('Worked on prompts.');
    expect(ctx.nextStep).toBe('Try a longer prompt');
    expect(ctx.interests).toBe('Likes farming and football.');
  });

  it('treats any unknown level_source as seed', () => {
    expect(contextFromRows({ level_source: 'something' }, '').levelSource).toBe('seed');
  });
});

describe('fetchLearnerContext', () => {
  beforeEach(() => {
    state.baseline = null;
    state.memory = null;
    state.throwOn = null;
  });

  it('combines the profile row and the interests memory', async () => {
    state.baseline = { communication_level: 3, level_source: 'measured', sessions_measured: 2 };
    state.memory = { summary: 'Builds solar lamps.' };
    const ctx = await fetchLearnerContext('u1');
    expect(ctx.level).toBe(3);
    expect(ctx.levelSource).toBe('measured');
    expect(ctx.interests).toBe('Builds solar lamps.');
  });

  it('returns defaults when a read throws', async () => {
    state.throwOn = 'learner_ai_memory';
    expect(await fetchLearnerContext('u1')).toEqual(EMPTY_LEARNER_CONTEXT);
  });
});

describe('buildLearnerContextBlock', () => {
  it('says the level is only a default for an unmeasured learner', () => {
    const block = buildLearnerContextBlock(EMPTY_LEARNER_CONTEXT, NOW);
    expect(block).toContain('LEARNER NOTES');
    expect(block).toContain('starting default');
    expect(block).toContain('has not been measured');
  });

  it('is empty for a measured learner with nothing else to say', () => {
    expect(buildLearnerContextBlock(measured(), NOW)).toBe('');
  });

  it('does not call a measured level a default', () => {
    const block = buildLearnerContextBlock(measured({ interests: 'Likes football.' }), NOW);
    expect(block).not.toContain('starting default');
    expect(block).toContain('Likes football.');
  });

  it('makes answering easier for short repliers and does not call it boredom', () => {
    const block = buildLearnerContextBlock(measured({ typicalReplyWords: 4 }), NOW);
    expect(block).toContain('about 4 words');
    expect(block).toMatch(/more often mean hard English, slow typing or a shared device than boredom/);
    expect(block).toContain('2 or 3 choices');
  });

  it('allows open questions for fuller writers', () => {
    const block = buildLearnerContextBlock(measured({ typicalReplyWords: 30 }), NOW);
    expect(block).toContain('open questions work well');
  });

  it('stays quiet about reply length in the middle range or with no measured sessions', () => {
    expect(buildLearnerContextBlock(measured({ typicalReplyWords: 12 }), NOW)).toBe('');
    expect(buildLearnerContextBlock(measured({ typicalReplyWords: 3, sessionsMeasured: 0 }), NOW)).toBe('');
  });

  it('opens with last time when there is a recent summary and next step', () => {
    const block = buildLearnerContextBlock(
      measured({
        lastSummary: 'Practised writing a clear image prompt.',
        lastArea: 'AI Learning',
        lastAt: '2026-12-07T12:00:00Z',
        nextStep: 'Add the lighting to your prompt.',
      }),
      NOW,
    );
    expect(block).toContain('Last session (AI Learning, 3 days ago): Practised writing a clear image prompt.');
    expect(block).toContain('A good next step for them: Add the lighting to your prompt.');
    expect(block).toMatch(/If it does not fit, skip it/);
    expect(block).toMatch(/next rung up/);
  });

  it('drops a last-session note that is too old to open with', () => {
    const block = buildLearnerContextBlock(
      measured({ lastSummary: 'Old topic.', lastAt: '2026-08-01T00:00:00Z', nextStep: 'Old step.' }),
      NOW,
    );
    expect(block).toBe('');
  });

  it('trims a very long interests memory', () => {
    const block = buildLearnerContextBlock(measured({ interests: 'x'.repeat(2000) }), NOW);
    expect(block.length).toBeLessThan(1200);
    expect(block).toContain('…');
  });

  it('tells the coach never to quote the notes', () => {
    expect(buildLearnerContextBlock(EMPTY_LEARNER_CONTEXT, NOW)).toMatch(/never quote or mention these notes/);
  });
});

describe('withLearnerNotes', () => {
  it('appends the notes below the prompt', () => {
    expect(withLearnerNotes('You are a coach.', 'LEARNER NOTES\n- x')).toBe('You are a coach.\n\nLEARNER NOTES\n- x');
  });

  it('leaves the prompt alone when there are no notes', () => {
    expect(withLearnerNotes('You are a coach.', '')).toBe('You are a coach.');
  });
});
