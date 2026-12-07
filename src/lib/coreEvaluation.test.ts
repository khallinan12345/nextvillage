import { describe, it, expect } from 'vitest';
import { GRID_STEPS } from './coreGrid';
import { evaluateStep, summaryLine, type EvalRow } from './coreEvaluation';

const foundations = GRID_STEPS['ai-foundations'];
const skills = GRID_STEPS['ai-ready-skills'];
const UND = 'Understanding AI: Core Concepts & Capabilities';
const mod = (id: string, sub: string, category = 'AI Proficiency') =>
  ({ learning_module_id: id, category, sub_category: sub, user_id: null });
const row = (id: string, score: number, day: number, extra: Partial<EvalRow> = {}, progress = 'completed'): EvalRow => ({
  learning_module_id: id, progress, certification_evaluation_score: score,
  updated_at: `2026-11-${String(day).padStart(2, '0')}T10:00:00Z`, ...extra,
});

describe('evaluateStep', () => {
  it('uses the latest three scored activities, so growth after early struggles shows', () => {
    const mods = ['a', 'b', 'c', 'd'].map(id => mod(id, UND));
    const ev = evaluateStep(foundations,
      [row('a', 0, 1), row('b', 2, 2), row('c', 3, 3), row('d', 3, 4)], mods);
    const und = ev.categories.find(c => c.label === 'Understanding AI')!;
    expect(und.count).toBe(3);
    expect(und.level).toBe('strong');
  });

  it('marks a category growing when most recent scores are below 2', () => {
    const mods = ['a', 'b', 'c'].map(id => mod(id, UND));
    const ev = evaluateStep(foundations, [row('a', 2, 1), row('b', 1, 2), row('c', 1, 3)], mods);
    expect(ev.categories.find(c => c.label === 'Understanding AI')!.level).toBe('developing');
    expect(ev.practice).toContainEqual({ label: 'Understanding AI', pageId: 'understanding-ai', kind: 'category' });
  });

  it('flags a weak AI Learning competency even when categories look fine', () => {
    const mods = [mod('a', UND), mod('b', UND), mod('c', UND)];
    const strong = { certification_evaluation_UNESCO_1_score: 3, certification_evaluation_UNESCO_2_score: 3,
      certification_evaluation_UNESCO_3_score: 3, certification_evaluation_UNESCO_4_score: 0 };
    const ev = evaluateStep(foundations, [row('a', 2, 1, strong), row('b', 3, 2, strong), row('c', 3, 3, strong)], mods);
    expect(ev.categories.find(c => c.label === 'Understanding AI')!.level).not.toBe('developing');
    expect(ev.practice.map(p => p.label)).toEqual(['Checking what AI says']);
  });

  it('for Skills, counts started sessions at 2+, ignores other libraries, and has no competencies', () => {
    const CT = 'Critical Thinking';
    const mods = [mod('a', CT, 'Skills'), mod('b', CT, 'AI Proficiency')];
    const ev = evaluateStep(skills, [row('a', 2, 1, {}, 'started'), row('b', 0, 2)], mods);
    const ct = ev.categories.find(c => c.label === 'Critical Thinking')!;
    expect(ct).toMatchObject({ count: 1, level: 'proficient' });
    expect(ev.competencies).toEqual([]);
  });

  it('lists categories with no scored activity as not started, never as practice areas', () => {
    const ev = evaluateStep(skills, [row('a', 3, 1)], [mod('a', 'Critical Thinking', 'Skills')]);
    expect(ev.notStarted.map(n => n.label)).toEqual(['Creativity', 'Problem-Solving', 'Digital Fluency', 'Communication']);
    expect(ev.practice).toEqual([]);
    const line = summaryLine(ev);
    expect(line).toContain('Proficient in 1 of 5');
    expect(line).toContain('Next up: Creativity');
    expect(line).not.toMatch(/Every category/);
  });

  it('says every category is Proficient only when nothing is growing or unstarted', () => {
    const subs = skills.categories.map(c => c.subCategory);
    const mods = subs.map((sub, i) => mod(`s${i}`, sub, 'Skills'));
    const ev = evaluateStep(skills, subs.map((_, i) => row(`s${i}`, 3, i + 1)), mods);
    expect(ev.practice).toEqual([]);
    expect(ev.notStarted).toEqual([]);
    expect(summaryLine(ev)).toMatch(/Every category is at Proficient or better/);
  });

  it('does not judge a competency from fewer than three sessions', () => {
    const weak = { certification_evaluation_UNESCO_4_score: 0 };
    const ev = evaluateStep(foundations, [row('a', 2, 1, weak), row('b', 2, 2, weak)], [mod('a', UND), mod('b', UND)]);
    expect(ev.competencies.find(c => c.label === 'Checking what AI says')).toMatchObject({ average: null, developing: false });
  });

  it('is gentle for a step the learner has not begun', () => {
    expect(summaryLine(evaluateStep(skills, [], []))).toMatch(/not started AI Ready Skills yet, and that is fine/);
  });
});

describe('summaryLine', () => {
  it('opens with what the learner achieved, then names what to practise', () => {
    const ev = evaluateStep(foundations, [row('a', 3, 1), row('b', 1, 2)],
      [mod('a', UND), mod('b', 'AI Ethics & Responsible Use')]);
    const line = summaryLine(ev);
    expect(line.startsWith('You are already Proficient in 1 of 5')).toBe(true);
    expect(line).toContain('AI Ethics & Responsible Use');
    expect(line).not.toMatch(/fail|poor|weak|deficient|behind/i);
  });
});
