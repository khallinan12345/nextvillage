import { describe, it, expect } from 'vitest';
import { draftMessage, firstName, groupLearners, quietSummary, GROUP_ORDER, type DigestLearner } from './leaderDigest';

const learner = (over: Partial<DigestLearner> = {}): DigestLearner => ({
  name: 'Ada Obi',
  group: 'slipping',
  active_days: 4,
  days_quiet: 19,
  last_active: '2026-11-20T10:00:00Z',
  last_session_line: 'Practised writing a clear image prompt',
  last_session_area: 'AI Learning',
  last_session_at: '2026-11-20T10:00:00Z',
  ...over,
});

describe('firstName', () => {
  it('uses the first word of the name', () => {
    expect(firstName('Ada Obi')).toBe('Ada');
    expect(firstName('  Ada   Obi ')).toBe('Ada');
  });
  it('falls back to a friendly word when there is no name', () => {
    expect(firstName(null)).toBe('there');
    expect(firstName('   ')).toBe('there');
  });
});

describe('groupLearners', () => {
  it('splits by group and keeps order', () => {
    const g = groupLearners([
      learner({ name: 'A', group: 'slipping' }),
      learner({ name: 'B', group: 'one_and_done' }),
      learner({ name: 'C', group: 'slipping' }),
      learner({ name: 'D', group: 'not_started' }),
    ]);
    expect(g.slipping.map(l => l.name)).toEqual(['A', 'C']);
    expect(g.one_and_done).toHaveLength(1);
    expect(g.not_started).toHaveLength(1);
    expect(GROUP_ORDER).toEqual(['slipping', 'one_and_done', 'not_started']);
  });

  it('ignores a learner with an unknown group instead of crashing', () => {
    const g = groupLearners([learner({ group: 'weird' as any })]);
    expect(g.slipping.length + g.one_and_done.length + g.not_started.length).toBe(0);
  });
});

describe('quietSummary', () => {
  it('says how long and how active', () => {
    expect(quietSummary(learner())).toBe('quiet for 19 days · 4 active days');
    expect(quietSummary(learner({ days_quiet: 1, active_days: 1, group: 'one_and_done' }))).toBe('quiet for 1 day · 1 active day');
  });
  it('says no activity for learners who have not started', () => {
    expect(quietSummary(learner({ group: 'not_started', days_quiet: null, active_days: 0 }))).toBe('No activity yet');
  });
});

describe('draftMessage', () => {
  it('quotes the last-session line as a note, with a full stop, and the area', () => {
    const m = draftMessage(learner());
    expect(m).toContain('Hi Ada,');
    expect(m).toContain('The last thing I saw you do on AI Learning: Practised writing a clear image prompt.');
  });

  it('does not double a full stop or question mark', () => {
    expect(draftMessage(learner({ last_session_line: 'Asked what AI is.' }))).toContain('Asked what AI is. I would');
    expect(draftMessage(learner({ last_session_line: 'Why is the sky blue?' }))).toContain('Why is the sky blue? I would');
  });

  it('still reads well without a last-session line', () => {
    const m = draftMessage(learner({ last_session_line: null, last_session_area: null }));
    expect(m).not.toContain('The last thing I saw you do');
    expect(m).toContain('Hi Ada,');
    expect(m).not.toMatch(/undefined|null/);
  });

  it('is gentle for every group and puts no pressure on the learner', () => {
    for (const group of GROUP_ORDER) {
      const m = draftMessage(learner({ group }));
      expect(m.length).toBeGreaterThan(60);
      expect(m).not.toMatch(/streak|you missed|behind|failed|lazy|must/i);
    }
  });

  it('asks a not-started learner about getting to a computer', () => {
    const m = draftMessage(learner({ group: 'not_started', last_session_line: null }));
    expect(m).toMatch(/log in|computer/i);
  });

  it('uses "there" when the name is missing', () => {
    expect(draftMessage(learner({ name: null }))).toContain('Hi there,');
  });
});
