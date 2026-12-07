// src/lib/makeItYours.ts
//
// "Make it yours" prompts for the AI Learning and AI Ready Skills pages.
//
// Both pages are mostly ready-made activities. The platform also lets a learner build their own
// ("Create Your Own"), and that works better: the skill is tied to something the learner already
// cares about. But only about one completed activity in twelve is self-created, because the
// blank form is a lot to face. These prompts lower that step: a card sits among the ready-made
// activities, names a real interest (a sport, a musician, what they want to do in life, family),
// and opens the existing Create Your Own form already filled in. The learner finishes the
// sentence and the platform builds the module as it always has.
//
// A prompt = one interest theme x one skill category. Pure data and helpers, no React, so it is
// easy to test and to extend.

export interface Theme {
  id: string;
  emoji: string;
  /** Short name used on the card, e.g. "your favorite sport". */
  label: string;
  /** The sentence the learner finishes. Always contains a "____" blank. */
  blank: string;
  /** A short note that keeps the topic safe and useful. */
  guide: string;
}

export interface CategoryAngle {
  /** Short skill name used in the title. */
  title: string;
  /** What the learner will practise, finishing "Help me ..." */
  focus: string;
}

export const THEMES: Theme[] = [
  {
    id: 'sport',
    emoji: '⚽',
    label: 'your favorite sport',
    blank: 'My favorite sport is ____.',
    guide: 'Think about the players, the rules, or how you train.',
  },
  {
    id: 'music',
    emoji: '🎵',
    label: 'your favorite musician',
    blank: 'My favorite musician or kind of music is ____.',
    guide: 'Think about the songs, the stories, or how music is made.',
  },
  {
    id: 'future',
    emoji: '🌱',
    label: 'what you want to do in life',
    blank: 'When I grow up, I want to ____.',
    guide: 'Think about the work, the skills, and the people you would help.',
  },
  {
    id: 'family',
    emoji: '🏡',
    label: 'your family and what they do',
    blank: 'Someone in my family is good at ____.',
    guide: 'Share what your family does well. Keep private worries to yourself.',
  },
  {
    id: 'fun',
    emoji: '🎮',
    label: 'something you do for fun',
    blank: 'For fun, I like to ____.',
    guide: 'A game, a hobby, a show, or a way you spend free time.',
  },
  {
    id: 'place',
    emoji: '🌍',
    label: 'a place or tradition you love',
    blank: 'Something I love about my community is ____.',
    guide: 'A food, a festival, a market, or a story people tell.',
  },
];

/** Keyed by the page's category id (AI Learning and AI Ready Skills use different ids). */
export const CATEGORY_ANGLES: Record<string, CategoryAngle> = {
  // AI Learning
  'understanding-ai': { title: 'How AI works', focus: 'understand how AI works and where it gets things wrong' },
  'prompt-engineering': { title: 'Talking to AI', focus: 'write clear, better instructions for AI and improve them step by step' },
  'evaluating-outputs': { title: 'Checking AI', focus: 'check whether an AI answer is true, fair and complete' },
  'ai-ethics': { title: 'Using AI fairly', focus: 'think about what is fair, safe and honest when AI is used' },
  applications: { title: 'AI that helps', focus: 'use AI to solve a real problem near me' },
  // AI Ready Skills
  'vibe-coding': { title: 'Build with AI', focus: 'describe something I want to build and test what AI makes' },
  'critical-thinking': { title: 'Think it through', focus: 'ask good questions and weigh the evidence before I decide' },
  creativity: { title: 'Create something new', focus: 'make something original and improve it with AI' },
  'problem-solving': { title: 'Solve a problem', focus: 'break a real problem into steps and try solutions' },
  'digital-fluency': { title: 'Get good with tools', focus: 'use my device and online tools with confidence and care' },
  communication: { title: 'Say it clearly', focus: 'explain my ideas clearly and listen to feedback' },
};

export interface MakeItYoursPrompt {
  /** Stable id: theme + category. */
  id: string;
  themeId: string;
  categoryId: string;
  emoji: string;
  /** Card headline, e.g. "Make it yours: your favorite sport". */
  headline: string;
  /** One line under the headline. */
  blurb: string;
  /** Pre-filled title for the Create Your Own form. */
  title: string;
  /** Pre-filled description for the Create Your Own form. */
  description: string;
}

export function buildPrompt(themeId: string, categoryId: string): MakeItYoursPrompt | null {
  const theme = THEMES.find(t => t.id === themeId);
  const angle = CATEGORY_ANGLES[categoryId];
  if (!theme || !angle) return null;
  const title = `${angle.title}: ${theme.label}`;
  return {
    id: `${theme.id}:${categoryId}`,
    themeId: theme.id,
    categoryId,
    emoji: theme.emoji,
    headline: `Make it yours: ${theme.label}`,
    blurb: `Build your own activity. Help me ${angle.focus}.`,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    description: `${theme.blank} Help me ${angle.focus}, using this. ${theme.guide}`,
  };
}

/**
 * Chooses which prompts to show for one category. Each category starts at a different theme so
 * the lists do not all look alike, and a prompt the learner has already turned into an activity
 * (same title among their own modules) is skipped. Deterministic: the same inputs give the same
 * cards, so a card does not jump around between visits.
 */
export function pickPrompts(
  categoryId: string,
  ownTitles: string[] = [],
  count = 3,
): MakeItYoursPrompt[] {
  if (!CATEGORY_ANGLES[categoryId]) return [];
  const taken = new Set(ownTitles.map(t => t.trim().toLowerCase()));
  const offset = Object.keys(CATEGORY_ANGLES).indexOf(categoryId) % THEMES.length;
  const out: MakeItYoursPrompt[] = [];
  for (let i = 0; i < THEMES.length && out.length < count; i++) {
    const theme = THEMES[(offset + i) % THEMES.length];
    const p = buildPrompt(theme.id, categoryId);
    if (p && !taken.has(p.title.trim().toLowerCase())) out.push(p);
  }
  return out;
}

/**
 * Puts one card after every `every` ready-made rows, spread through the list. When the list is
 * shorter than `every`, the cards still appear at the end so a learner always sees them.
 */
export function interleave<R, C>(rows: R[], cards: C[], every = 3): Array<{ kind: 'row'; item: R } | { kind: 'card'; item: C }> {
  const out: Array<{ kind: 'row'; item: R } | { kind: 'card'; item: C }> = [];
  let next = 0;
  rows.forEach((row, i) => {
    out.push({ kind: 'row', item: row });
    if ((i + 1) % every === 0 && next < cards.length) out.push({ kind: 'card', item: cards[next++] });
  });
  while (next < cards.length) out.push({ kind: 'card', item: cards[next++] });
  return out;
}

// ── How much of a learner's work is their own ───────────────────────────────

export interface ActivityRow {
  learning_module_id: string | null;
  progress: string | null;
}

export interface SelfDirectedShare {
  own: number;
  total: number;
  /** 0 to 1; 0 when nothing is completed yet. */
  share: number;
  /** True once at least half of the completed activities are the learner's own. */
  meetsHalf: boolean;
}

/** Counts completed activities, and how many of them the learner created themselves. */
export function selfDirectedShare(rows: ActivityRow[], ownModuleIds: Iterable<string>): SelfDirectedShare {
  const own = new Set(ownModuleIds);
  const done = rows.filter(r => r.progress === 'completed' && r.learning_module_id);
  const ownDone = done.filter(r => own.has(r.learning_module_id as string)).length;
  const total = done.length;
  return {
    own: ownDone,
    total,
    share: total === 0 ? 0 : ownDone / total,
    meetsHalf: total > 0 && ownDone * 2 >= total,
  };
}
