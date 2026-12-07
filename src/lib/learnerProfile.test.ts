import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  learnerMessages,
  medianReplyWords,
  blendReplyWords,
  clampLevel,
  parseProfileUpdate,
  buildUpdatePrompt,
  updateLearnerProfile,
  MIN_LEARNER_MESSAGES,
  isSameSitting,
  sessionSignature,
  resetProfileUpdateGuard,
} from './learnerProfile';

// Supabase is mocked so nothing touches a network or a database. The state
// object lets each test choose what the row holds and what the save returns.
vi.mock('./supabaseClient', () => {
  const state = {
    counters: null as null | { sessions_measured: number; typical_reply_words: number | null; last_session_at?: string | null; last_session_area?: string | null; communication_strategy?: any; learning_strategy?: any },
    updated: [] as any[],
    updatePayload: null as any,
    updateError: null as any,
  };
  return {
    supabase: {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(() => Promise.resolve({ data: state.counters, error: null })),
          })),
        })),
        update: vi.fn((payload: any) => {
          state.updatePayload = payload;
          return {
            eq: vi.fn(() => ({
              select: vi.fn(() => Promise.resolve({ data: state.updated, error: state.updateError })),
            })),
          };
        }),
      })),
    },
    __state: state,
  };
});

vi.mock('./chatClient', () => ({ chatJSON: vi.fn() }));

import { chatJSON } from './chatClient';
import * as supabaseModule from './supabaseClient';
const state = (supabaseModule as any).__state;

const strategies = {
  communication_strategy: { preferred_tone: 'warm', interaction_style: 'guided', detail_level: 'simple', recommendations: [] },
  learning_strategy: { learning_style: 'concrete', motivation_approach: 'small wins', pacing_preference: 'slow', recommendations: [] },
};

const sessionOf = (n: number, text = 'I like solar panels for my school') => [
  { role: 'assistant', content: 'Hello!' },
  ...Array.from({ length: n }, () => ({ role: 'user', content: text })),
];

const baseInput = {
  userId: 'u1',
  page: 'AILearningPage',
  area: 'AI Learning',
  communicationStrategy: strategies.communication_strategy,
  learningStrategy: strategies.learning_strategy,
  communicationLevel: 1,
};

describe('learnerMessages / medianReplyWords', () => {
  it('keeps only non-empty learner messages', () => {
    const msgs = [
      { role: 'assistant', content: 'hi' },
      { role: 'user', content: '  hello there  ' },
      { role: 'user', content: '   ' },
      { role: 'system', content: 'x' },
    ];
    expect(learnerMessages(msgs)).toEqual(['hello there']);
  });

  it('uses the median so one long paste does not skew it', () => {
    expect(medianReplyWords(['yes', 'ok sure', 'a b c d e f g h i j k l m n o p q r s t u v w x y z'])).toBe(2);
  });

  it('averages the two middle values for an even count', () => {
    expect(medianReplyWords(['one', 'one two three'])).toBe(2);
  });

  it('is null with no messages', () => {
    expect(medianReplyWords([])).toBeNull();
  });
});

describe('blendReplyWords', () => {
  it('starts from this session when nothing is stored', () => {
    expect(blendReplyWords(null, 0, 6)).toBe(6);
    expect(blendReplyWords(undefined, 3, 6)).toBe(6);
  });

  it('weights each past session equally', () => {
    expect(blendReplyWords(10, 3, 2)).toBe(8); // (10*3 + 2) / 4
  });

  it('keeps the old value when there is nothing new', () => {
    expect(blendReplyWords(7.5, 2, null)).toBe(7.5);
  });
});

describe('clampLevel', () => {
  it('moves at most one step from the current level', () => {
    expect(clampLevel(1, 3)).toBe(2);
    expect(clampLevel(2, 0)).toBe(1);
  });

  it('stays inside 0 to 3', () => {
    expect(clampLevel(3, 9)).toBe(3);
    expect(clampLevel(0, -4)).toBe(0);
  });

  it('keeps the current level when the model gives nonsense', () => {
    expect(clampLevel(2, 'three')).toBe(2);
    expect(clampLevel(2, undefined)).toBe(2);
    expect(clampLevel(2, NaN)).toBe(2);
  });
});

describe('parseProfileUpdate', () => {
  it('rejects a reply with no strategies so a bad answer cannot wipe a profile', () => {
    expect(parseProfileUpdate(null, 1)).toBeNull();
    expect(parseProfileUpdate({ communication_level: 2 }, 1)).toBeNull();
    expect(parseProfileUpdate({ ...strategies, communication_strategy: [] }, 1)).toBeNull();
  });

  it('trims and caps the summary and next step', () => {
    const long = 'word '.repeat(200);
    const out = parseProfileUpdate({ ...strategies, last_session_summary: long, next_step: '  Try one more  ' }, 1)!;
    expect(out.lastSessionSummary!.length).toBeLessThanOrEqual(240);
    expect(out.lastSessionSummary!.endsWith('…')).toBe(true);
    expect(out.nextStep).toBe('Try one more');
  });

  it('turns empty or missing lines into null', () => {
    const out = parseProfileUpdate({ ...strategies, last_session_summary: '  ', next_step: 5 }, 1)!;
    expect(out.lastSessionSummary).toBeNull();
    expect(out.nextStep).toBeNull();
  });

  it('clamps the level', () => {
    expect(parseProfileUpdate({ ...strategies, communication_level: 3 }, 0)!.communicationLevel).toBe(1);
  });
});

describe('buildUpdatePrompt', () => {
  it('names the area, quotes the excerpt and warns that short replies are not boredom', () => {
    const p = buildUpdatePrompt({
      area: 'English Skills',
      communicationStrategy: strategies.communication_strategy,
      learningStrategy: strategies.learning_strategy,
      communicationLevel: 2,
      excerpt: '[Turn 1] hello',
    });
    expect(p).toContain('NEW SESSION (English Skills)');
    expect(p).toContain('[Turn 1] hello');
    expect(p).toContain('Current communication_level: 2');
    expect(p).toMatch(/short reply is NOT a reason to lower/i);
    expect(p).toContain('last_session_summary');
    expect(p).toContain('next_step');
  });
});

describe('updateLearnerProfile', () => {
  beforeEach(() => {
    vi.mocked(chatJSON).mockReset();
    resetProfileUpdateGuard();
    state.counters = { sessions_measured: 0, typical_reply_words: null };
    state.updated = [{ user_id: 'u1' }];
    state.updatePayload = null;
    state.updateError = null;
  });

  it('skips when the learner wrote too little, without calling the model', async () => {
    const out = await updateLearnerProfile({ ...baseInput, messages: sessionOf(MIN_LEARNER_MESSAGES - 1) });
    expect(out).toBeNull();
    expect(chatJSON).not.toHaveBeenCalled();
  });

  it('skips when there is no profile to nudge', async () => {
    const out = await updateLearnerProfile({
      ...baseInput,
      communicationStrategy: null,
      learningStrategy: null,
      messages: sessionOf(5),
    });
    expect(out).toBeNull();
    expect(chatJSON).not.toHaveBeenCalled();
  });

  it('marks the level measured and records reply length, summary and next step', async () => {
    vi.mocked(chatJSON).mockResolvedValue({
      ...strategies,
      communication_level: 2,
      last_session_summary: 'Worked on how solar panels make power.',
      next_step: 'Explain it to a friend in two sentences.',
      changes_made: 'Level up',
    });
    const out = await updateLearnerProfile({ ...baseInput, messages: sessionOf(4) });

    expect(out).not.toBeNull();
    expect(out!.communicationLevel).toBe(2);
    expect(out!.levelSource).toBe('measured');
    expect(state.updatePayload.level_source).toBe('measured');
    expect(state.updatePayload.communication_level).toBe(2);
    expect(state.updatePayload.sessions_measured).toBe(1);
    expect(state.updatePayload.typical_reply_words).toBe(7); // "I like solar panels for my school"
    expect(state.updatePayload.last_session_area).toBe('AI Learning');
    expect(state.updatePayload.last_session_summary).toBe('Worked on how solar panels make power.');
    expect(state.updatePayload.next_step).toBe('Explain it to a friend in two sentences.');
  });

  it('still counts as measured when the level stays at 1 — measured at 1 is not the seed', async () => {
    vi.mocked(chatJSON).mockResolvedValue({ ...strategies, communication_level: 1 });
    await updateLearnerProfile({ ...baseInput, messages: sessionOf(3) });
    expect(state.updatePayload.communication_level).toBe(1);
    expect(state.updatePayload.level_source).toBe('measured');
  });

  it('blends into the stored average and counts the session', async () => {
    state.counters = { sessions_measured: 3, typical_reply_words: 11 };
    vi.mocked(chatJSON).mockResolvedValue({ ...strategies, communication_level: 1 });
    await updateLearnerProfile({ ...baseInput, messages: sessionOf(3, 'one two three four') });
    expect(state.updatePayload.sessions_measured).toBe(4);
    expect(state.updatePayload.typical_reply_words).toBe(9.3); // (11*3 + 4) / 4 = 9.25 → 9.3
  });

  it('refuses to jump more than one level even if the model does', async () => {
    vi.mocked(chatJSON).mockResolvedValue({ ...strategies, communication_level: 3 });
    const out = await updateLearnerProfile({ ...baseInput, messages: sessionOf(4) });
    expect(out!.communicationLevel).toBe(2);
  });

  it('returns null and saves nothing when the model reply is unusable', async () => {
    vi.mocked(chatJSON).mockResolvedValue({ note: 'sorry' });
    const out = await updateLearnerProfile({ ...baseInput, messages: sessionOf(4) });
    expect(out).toBeNull();
    expect(state.updatePayload).toBeNull();
  });

  it('returns null when the model call throws', async () => {
    vi.mocked(chatJSON).mockRejectedValue(new Error('network'));
    await expect(updateLearnerProfile({ ...baseInput, messages: sessionOf(4) })).resolves.toBeNull();
  });

  it('returns null when the save fails or hits no row', async () => {
    vi.mocked(chatJSON).mockResolvedValue({ ...strategies, communication_level: 1 });
    state.updateError = { message: 'denied' };
    expect(await updateLearnerProfile({ ...baseInput, messages: sessionOf(4) })).toBeNull();

    state.updateError = null;
    state.updated = [];
    expect(await updateLearnerProfile({ ...baseInput, messages: sessionOf(4) })).toBeNull();
  });
});

describe('isSameSitting', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  it('is true for the same area within 30 minutes', () => {
    expect(isSameSitting('2026-12-10T11:45:00Z', 'AI Learning', 'AI Learning', now)).toBe(true);
  });
  it('is false after 30 minutes, for another area, or with no history', () => {
    expect(isSameSitting('2026-12-10T11:00:00Z', 'AI Learning', 'AI Learning', now)).toBe(false);
    expect(isSameSitting('2026-12-10T11:45:00Z', 'English Skills', 'AI Learning', now)).toBe(false);
    expect(isSameSitting(null, null, 'AI Learning', now)).toBe(false);
    expect(isSameSitting('garbage', 'AI Learning', 'AI Learning', now)).toBe(false);
  });
});

describe('sessionSignature', () => {
  it('changes when the learner writes more, and not otherwise', () => {
    const a = sessionSignature('u1', ['one', 'two', 'three']);
    expect(sessionSignature('u1', ['one', 'two', 'three'])).toBe(a);
    expect(sessionSignature('u1', ['one', 'two', 'three', 'four'])).not.toBe(a);
    expect(sessionSignature('u2', ['one', 'two', 'three'])).not.toBe(a);
  });
});

describe('updateLearnerProfile: reached from several triggers', () => {
  beforeEach(() => {
    vi.mocked(chatJSON).mockReset();
    resetProfileUpdateGuard();
    state.counters = { sessions_measured: 2, typical_reply_words: 8 };
    state.updated = [{ user_id: 'u1' }];
    state.updatePayload = null;
    state.updateError = null;
    vi.mocked(chatJSON).mockResolvedValue({ ...strategies, communication_level: 1 });
  });

  it('assesses the same conversation state only once', async () => {
    const msgs = sessionOf(4);
    expect(await updateLearnerProfile({ ...baseInput, messages: msgs })).not.toBeNull();
    expect(await updateLearnerProfile({ ...baseInput, messages: msgs })).toBeNull();
    expect(chatJSON).toHaveBeenCalledTimes(1);
  });

  it('runs again when the learner has written more since', async () => {
    await updateLearnerProfile({ ...baseInput, messages: sessionOf(3) });
    expect(await updateLearnerProfile({ ...baseInput, messages: sessionOf(5) })).not.toBeNull();
    expect(chatJSON).toHaveBeenCalledTimes(2);
  });

  it('ignores a second call that arrives while the first is still running', async () => {
    const msgs = sessionOf(4);
    const [a, b] = await Promise.all([
      updateLearnerProfile({ ...baseInput, messages: msgs }),
      updateLearnerProfile({ ...baseInput, messages: msgs }),
    ]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(chatJSON).toHaveBeenCalledTimes(1);
  });

  it('lets a failed attempt be retried', async () => {
    vi.mocked(chatJSON).mockRejectedValueOnce(new Error('network'));
    const msgs = sessionOf(4);
    expect(await updateLearnerProfile({ ...baseInput, messages: msgs })).toBeNull();
    expect(await updateLearnerProfile({ ...baseInput, messages: msgs })).not.toBeNull();
  });

  it('does not count a continued sitting as another session', async () => {
    state.counters = { sessions_measured: 2, typical_reply_words: 8, last_session_at: new Date(Date.now() - 5 * 60_000).toISOString(), last_session_area: 'AI Learning' };
    await updateLearnerProfile({ ...baseInput, messages: sessionOf(5) });
    expect(state.updatePayload.sessions_measured).toBe(2);
  });

  it('counts a new sitting after a long gap', async () => {
    state.counters = { sessions_measured: 2, typical_reply_words: 8, last_session_at: new Date(Date.now() - 3 * 3600_000).toISOString(), last_session_area: 'AI Learning' };
    await updateLearnerProfile({ ...baseInput, messages: sessionOf(5) });
    expect(state.updatePayload.sessions_measured).toBe(3);
  });
});

describe('updateLearnerProfile: strategies from the stored row', () => {
  beforeEach(() => {
    vi.mocked(chatJSON).mockReset();
    resetProfileUpdateGuard();
    state.updated = [{ user_id: 'u1' }];
    state.updatePayload = null;
    state.updateError = null;
    vi.mocked(chatJSON).mockResolvedValue({ ...strategies, communication_level: 1 });
  });

  it('works for a page that never loaded the strategies', async () => {
    state.counters = { sessions_measured: 1, typical_reply_words: 5, ...strategies } as any;
    const out = await updateLearnerProfile({ userId: 'u1', page: 'MathSkillsPage', area: 'Math Skills', messages: sessionOf(4), communicationLevel: 1 });
    expect(out).not.toBeNull();
    expect(chatJSON).toHaveBeenCalledTimes(1);
    expect(state.updatePayload.last_session_area).toBe('Math Skills');
  });

  it('prefers the stored strategies over a stale copy held by the page', async () => {
    state.counters = { sessions_measured: 0, typical_reply_words: null, communication_strategy: { ...strategies.communication_strategy, preferred_tone: 'STORED TONE' }, learning_strategy: strategies.learning_strategy } as any;
    await updateLearnerProfile({ ...baseInput, communicationStrategy: { ...strategies.communication_strategy, preferred_tone: 'STALE TONE' }, messages: sessionOf(4) });
    const prompt = vi.mocked(chatJSON).mock.calls[0][0].messages[0].content as string;
    expect(prompt).toContain('STORED TONE');
    expect(prompt).not.toContain('STALE TONE');
  });

  it('falls back to the page copy when the row has none', async () => {
    state.counters = { sessions_measured: 0, typical_reply_words: null } as any;
    expect(await updateLearnerProfile({ ...baseInput, messages: sessionOf(4) })).not.toBeNull();
  });

  it('skips when neither the row nor the page has any profile', async () => {
    state.counters = null;
    const out = await updateLearnerProfile({ userId: 'u1', page: 'MathSkillsPage', area: 'Math Skills', messages: sessionOf(4), communicationLevel: 1 });
    expect(out).toBeNull();
    expect(chatJSON).not.toHaveBeenCalled();
  });
});
