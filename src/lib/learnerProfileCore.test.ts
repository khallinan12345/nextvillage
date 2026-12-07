import { describe, it, expect } from 'vitest';
import { buildExcerpt, buildProfilePatch, parseModelJson } from './learnerProfileCore';

const parsed = {
  communicationStrategy: { preferred_tone: 'warm' },
  learningStrategy: { learning_style: 'concrete' },
  communicationLevel: 2,
  lastSessionSummary: 'Practised writing a clear prompt.',
  nextStep: 'Try adding a place name.',
};

describe('parseModelJson', () => {
  it('reads plain JSON', () => {
    expect(parseModelJson('{"a":1}')).toEqual({ a: 1 });
  });
  it('reads JSON inside code fences or after chatter', () => {
    expect(parseModelJson('Here you go:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it('returns null for text with no object or broken JSON', () => {
    expect(parseModelJson('no json here')).toBeNull();
    expect(parseModelJson('{"a":')).toBeNull();
    expect(parseModelJson(undefined as any)).toBeNull();
  });
});

describe('buildExcerpt', () => {
  it('numbers the last twelve learner messages', () => {
    const mine = Array.from({ length: 15 }, (_, i) => `m${i + 1}`);
    const ex = buildExcerpt(mine);
    expect(ex.startsWith('[Turn 1] m4')).toBe(true);
    expect(ex.endsWith('[Turn 12] m15')).toBe(true);
  });
});

describe('buildProfilePatch', () => {
  const at = new Date('2026-12-07T10:00:00Z');
  const now = new Date('2026-12-07T11:00:00Z');

  it('counts a new session and marks the level as measured', () => {
    const { patch } = buildProfilePatch({
      counters: { sessions_measured: 2, typical_reply_words: 6, last_session_at: '2026-12-01T10:00:00Z', last_session_area: 'AI Learning' },
      parsed, mine: ['one two three four five six eight', 'a b c d e f g h i'], area: 'Math Skills', at, now,
    });
    expect(patch.sessions_measured).toBe(3);
    expect(patch.level_source).toBe('measured');
    expect(patch.last_session_at).toBe(at.toISOString());
    expect(patch.level_measured_at).toBe(now.toISOString());
    expect(patch.updated_at).toBe(now.toISOString());
    expect(patch.last_session_area).toBe('Math Skills');
    expect(patch.communication_level).toBe(2);
  });

  it('does not count a second look at the same sitting as another session', () => {
    const { patch } = buildProfilePatch({
      counters: { sessions_measured: 2, last_session_at: '2026-12-07T09:50:00Z', last_session_area: 'Math Skills' },
      parsed, mine: ['a b c', 'd e f', 'g h i'], area: 'Math Skills', at, now,
    });
    expect(patch.sessions_measured).toBe(2);
  });

  it('starts at one session and sets the reply length for a first measurement', () => {
    const { patch, typicalReplyWords } = buildProfilePatch({
      counters: null, parsed, mine: ['a b c d', 'a b c d', 'a b c d'], area: 'AI Learning', at, now,
    });
    expect(patch.sessions_measured).toBe(1);
    expect(typicalReplyWords).toBe(4);
    expect(patch.typical_reply_words).toBe(4);
  });
});
