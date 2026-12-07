import { describe, it, expect } from 'vitest';
import { analyzeSession, buildSessionGuidance, withSessionGuidance } from './sessionSignals';

const u = (text: string) => ({ role: 'user', content: text });
const a = (text = 'Coach says something') => ({ role: 'assistant', content: text });
const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
const convo = (...lens: number[]) => lens.flatMap(n => [a(), u(words(n))]);

describe('analyzeSession', () => {
  it('reads nothing from fewer than three learner messages', () => {
    const s = analyzeSession(convo(2, 2));
    expect(s).toMatchObject({ learnerTurns: 2, shortening: false, steady: false });
  });

  it('ignores the coach, empty messages and non-text content', () => {
    const s = analyzeSession([a('a long coach message with many words in it'), u('  '), { role: 'user', content: { x: 1 } }, u('hello there')]);
    expect(s.learnerTurns).toBe(1);
    expect(s.words).toEqual([2]);
  });

  it('spots replies that were fuller and have become much shorter', () => {
    expect(analyzeSession(convo(14, 12, 3, 2)).shortening).toBe(true);
  });

  it('spots a run of one-or-two-word replies even with no earlier long ones', () => {
    expect(analyzeSession(convo(2, 1, 2)).shortening).toBe(true);
  });

  it('does not call a naturally short writer "shrinking"', () => {
    expect(analyzeSession(convo(5, 6, 4, 4)).shortening).toBe(false);
  });

  it('does not call a small dip shrinking', () => {
    expect(analyzeSession(convo(14, 12, 9, 8)).shortening).toBe(false);
  });

  it('spots steady, detailed replies', () => {
    const s = analyzeSession(convo(10, 14, 15, 16));
    expect(s.steady).toBe(true);
    expect(s.shortening).toBe(false);
  });

  it('needs four turns before calling anything steady', () => {
    expect(analyzeSession(convo(15, 16, 17)).steady).toBe(false);
  });

  it('is never both shortening and steady', () => {
    for (const lens of [[14, 12, 3, 2], [2, 1, 2], [13, 14, 15, 16], [20, 5, 20, 5]]) {
      const s = analyzeSession(convo(...lens));
      expect(s.shortening && s.steady).toBe(false);
    }
  });
});

describe('buildSessionGuidance', () => {
  it('says nothing early in a session', () => {
    expect(buildSessionGuidance(analyzeSession(convo(10, 12)))).toBe('');
  });

  it('for shrinking replies, makes answering easier and forbids remarking on it', () => {
    const g = buildSessionGuidance(analyzeSession(convo(14, 12, 3, 2)));
    expect(g).toContain('choices');
    expect(g).toContain('voice');
    expect(g).toContain('Pidgin');
    expect(g).toMatch(/not boredom/i);
    expect(g).toMatch(/never quote or mention/i);
    expect(g).not.toMatch(/streak|lazy|disengaged/i);
  });

  it('for steady replies, raises the challenge only if the answers were correct', () => {
    const g = buildSessionGuidance(analyzeSession(convo(10, 14, 15, 16)));
    expect(g).toMatch(/last two answers were correct/);
    expect(g).toMatch(/stay where you are/);
  });

  it('asks for one small next step once the session has run four turns, and not before', () => {
    expect(buildSessionGuidance(analyzeSession(convo(9, 9, 9)))).toBe('');
    expect(buildSessionGuidance(analyzeSession(convo(9, 9, 9, 9)))).toMatch(/ONE small, concrete thing/);
  });
});

describe('withSessionGuidance', () => {
  it('returns the prompt unchanged when there is nothing to add', () => {
    expect(withSessionGuidance('SYSTEM', convo(5))).toBe('SYSTEM');
    expect(withSessionGuidance('SYSTEM', undefined as any)).toBe('SYSTEM');
  });
  it('appends the block after the prompt', () => {
    const out = withSessionGuidance('SYSTEM', convo(14, 12, 3, 2));
    expect(out.startsWith('SYSTEM\n\nTHIS SESSION SO FAR')).toBe(true);
  });
});
