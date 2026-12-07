import { describe, it, expect } from 'vitest';
import {
  THEMES, CATEGORY_ANGLES, buildPrompt, pickPrompts, interleave, selfDirectedShare,
} from './makeItYours';

describe('buildPrompt', () => {
  it('turns a theme and a skill into a pre-filled title and description with a blank to finish', () => {
    const p = buildPrompt('sport', 'understanding-ai');
    expect(p).not.toBeNull();
    expect(p!.title).toBe('How AI works: your favorite sport');
    expect(p!.headline).toBe('Make it yours: your favorite sport');
    expect(p!.description).toContain('My favorite sport is ____.');
    expect(p!.description).toContain('understand how AI works');
  });

  it('returns null for an unknown theme or category', () => {
    expect(buildPrompt('nope', 'understanding-ai')).toBeNull();
    expect(buildPrompt('sport', 'nope')).toBeNull();
  });

  it('keeps the family prompt about what the family does well, not private worries', () => {
    const p = buildPrompt('family', 'communication')!;
    expect(p.description).toMatch(/good at/);
    expect(p.description).toMatch(/private worries/);
  });

  it('covers every theme in every category the two pages use', () => {
    for (const cat of Object.keys(CATEGORY_ANGLES)) {
      for (const t of THEMES) {
        const p = buildPrompt(t.id, cat)!;
        expect(p.title.length).toBeGreaterThan(5);
        expect(p.description).toContain('____');
      }
    }
  });

  it('includes the interests Kevin named: sport, musician, what to do in life, family', () => {
    const ids = THEMES.map(t => t.id);
    expect(ids).toEqual(expect.arrayContaining(['sport', 'music', 'future', 'family']));
  });
});

describe('pickPrompts', () => {
  it('returns three different themes, deterministically', () => {
    const a = pickPrompts('prompt-engineering');
    const b = pickPrompts('prompt-engineering');
    expect(a).toHaveLength(3);
    expect(new Set(a.map(p => p.themeId)).size).toBe(3);
    expect(a.map(p => p.id)).toEqual(b.map(p => p.id));
  });

  it('starts at a different theme in different categories', () => {
    expect(pickPrompts('understanding-ai')[0].themeId).not.toBe(pickPrompts('prompt-engineering')[0].themeId);
  });

  it('skips a prompt the learner has already turned into an activity', () => {
    const first = pickPrompts('applications')[0];
    const after = pickPrompts('applications', [first.title.toUpperCase()]);
    expect(after.map(p => p.id)).not.toContain(first.id);
    expect(after).toHaveLength(3);
  });

  it('returns nothing for a category it does not know', () => {
    expect(pickPrompts('what-is-ai')).toEqual([]);
  });
});

describe('interleave', () => {
  it('puts a card after every third row', () => {
    const out = interleave(['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], ['c1', 'c2'], 3);
    expect(out.map(e => e.item)).toEqual(['r1', 'r2', 'r3', 'c1', 'r4', 'r5', 'r6', 'c2']);
  });

  it('still shows the cards when the list is short or empty', () => {
    expect(interleave(['r1'], ['c1', 'c2']).map(e => e.item)).toEqual(['r1', 'c1', 'c2']);
    expect(interleave([], ['c1']).map(e => e.kind)).toEqual(['card']);
  });
});

describe('selfDirectedShare', () => {
  const rows = [
    { learning_module_id: 'a', progress: 'completed' },
    { learning_module_id: 'b', progress: 'completed' },
    { learning_module_id: 'c', progress: 'completed' },
    { learning_module_id: 'd', progress: 'started' },
    { learning_module_id: null, progress: 'completed' },
  ];

  it('counts only completed activities, and how many are the learner\'s own', () => {
    const s = selfDirectedShare(rows, ['a', 'd']);
    expect(s).toMatchObject({ own: 1, total: 3 });
    expect(s.share).toBeCloseTo(1 / 3);
    expect(s.meetsHalf).toBe(false);
  });

  it('meets the goal at exactly half', () => {
    const s = selfDirectedShare(rows.slice(0, 2), ['a']);
    expect(s).toMatchObject({ own: 1, total: 2, meetsHalf: true });
  });

  it('is not met when nothing is completed yet', () => {
    expect(selfDirectedShare([], [])).toMatchObject({ own: 0, total: 0, share: 0, meetsHalf: false });
  });
});
