import { describe, it, expect } from 'vitest';
import { groupByLearner, type ChatSafetyFlag } from './chatSafetyGroups';

const flag = (id: string, user: string, at: string, name: string | null = 'Ada'): ChatSafetyFlag => ({
  id, user_id: user, learner_name: name, page: 'P', category: 'self_harm', excerpt: id, created_at: at, organizations: { name: 'Org' },
});

describe('groupByLearner', () => {
  it('puts one learner\'s alerts in one entry, oldest first', () => {
    const g = groupByLearner([flag('c', 'u1', '2026-12-08T15:56:00Z'), flag('a', 'u1', '2026-12-08T15:39:00Z'), flag('b', 'u1', '2026-12-08T15:53:00Z')]);
    expect(g).toHaveLength(1);
    expect(g[0].flags.map(f => f.id)).toEqual(['a', 'b', 'c']);
  });

  it('lists the learner with the newest alert first', () => {
    const g = groupByLearner([flag('x', 'u1', '2026-12-07T10:00:00Z'), flag('y', 'u2', '2026-12-08T10:00:00Z'), flag('z', 'u1', '2026-12-07T11:00:00Z')]);
    expect(g.map(x => x.userId)).toEqual(['u2', 'u1']);
  });

  it('names a learner with no name on file plainly', () => {
    expect(groupByLearner([flag('a', 'u1', '2026-12-08T10:00:00Z', null)])[0].name).toBe('A learner');
  });

  it('returns nothing for no alerts', () => {
    expect(groupByLearner([])).toEqual([]);
  });
});
