// src/lib/learnerContext.ts
//
// The read side of the shared learner model: one fetch, one prompt block.
//
// learnerProfile.ts WRITES what we learn about a learner after a session.
// This file READS it back, so every coach opens with the same picture:
//   - is the reading level measured, or just the default we start everyone on?
//   - how long are this learner's replies, usually?
//   - what do they care about? (learner_ai_memory)
//   - what did they do last time, and what is one good next step?
//
// buildLearnerContextBlock() returns a short block of private notes to append
// to a coach's system prompt. It is deliberately compact (a few lines): it is
// sent on every call from a page, so its size is cost.
//
// Neither function throws. A learner with no row, or a failed read, simply
// gets the defaults and the page carries on.

import { supabase } from './supabaseClient';
import type { LevelSource } from './learnerProfile';

export interface LearnerContext {
  level: number;
  levelSource: LevelSource;
  sessionsMeasured: number;
  typicalReplyWords: number | null;
  lastSummary: string | null;
  lastArea: string | null;
  lastAt: string | null;
  nextStep: string | null;
  /** Interests, goals and ongoing projects (learner_ai_memory). */
  interests: string;
}

export const EMPTY_LEARNER_CONTEXT: LearnerContext = {
  level: 1,
  levelSource: 'seed',
  sessionsMeasured: 0,
  typicalReplyWords: null,
  lastSummary: null,
  lastArea: null,
  lastAt: null,
  nextStep: null,
  interests: '',
};

/** Replies this short or shorter get "make answering easier" guidance. */
export const SHORT_REPLY_WORDS = 6;
/** Replies this long or longer mean open questions are fine. */
export const FULL_REPLY_WORDS = 25;
/** A last-session note older than this is no longer worth opening with. */
export const LAST_SESSION_MAX_DAYS = 60;
const MAX_INTERESTS_CHARS = 700;

// ── Read ──────────────────────────────────────────────────────────────────

export function contextFromRows(
  baseline: Record<string, any> | null | undefined,
  memorySummary: string | null | undefined,
): LearnerContext {
  const b = baseline ?? {};
  const level = typeof b.communication_level === 'number' ? b.communication_level : EMPTY_LEARNER_CONTEXT.level;
  const words = b.typical_reply_words == null ? null : Number(b.typical_reply_words);
  return {
    level,
    levelSource: b.level_source === 'measured' ? 'measured' : 'seed',
    sessionsMeasured: Math.max(0, Number(b.sessions_measured ?? 0)),
    typicalReplyWords: words !== null && Number.isFinite(words) ? words : null,
    lastSummary: typeof b.last_session_summary === 'string' && b.last_session_summary.trim() ? b.last_session_summary.trim() : null,
    lastArea: typeof b.last_session_area === 'string' && b.last_session_area.trim() ? b.last_session_area.trim() : null,
    lastAt: typeof b.last_session_at === 'string' ? b.last_session_at : null,
    nextStep: typeof b.next_step === 'string' && b.next_step.trim() ? b.next_step.trim() : null,
    interests: typeof memorySummary === 'string' ? memorySummary.trim() : '',
  };
}

/** Reads the learner's shared profile and interests memory in parallel. */
export async function fetchLearnerContext(userId: string): Promise<LearnerContext> {
  try {
    const [baseline, memory] = await Promise.all([
      supabase
        .from('user_personality_baseline')
        .select('communication_level, level_source, sessions_measured, typical_reply_words, last_session_summary, last_session_area, last_session_at, next_step')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('learner_ai_memory')
        .select('summary')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    return contextFromRows(baseline.data, memory.data?.summary);
  } catch (err) {
    console.warn('[learnerContext] fetch failed, using defaults:', err);
    return EMPTY_LEARNER_CONTEXT;
  }
}

// ── Build the prompt block ────────────────────────────────────────────────

export function describeAge(then: string | null, now: Date): { text: string; days: number } | null {
  if (!then) return null;
  const t = new Date(then).getTime();
  if (!Number.isFinite(t)) return null;
  const days = Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
  if (days === 0) return { text: 'earlier today', days };
  if (days === 1) return { text: 'yesterday', days };
  if (days < 14) return { text: `${days} days ago`, days };
  return { text: `about ${Math.round(days / 7)} weeks ago`, days };
}

/**
 * Private notes for the coach, or '' when there is nothing to say. Pass the
 * result to the end of a system prompt.
 */
export function buildLearnerContextBlock(ctx: LearnerContext, now: Date = new Date()): string {
  const lines: string[] = [];

  if (ctx.levelSource === 'seed') {
    lines.push(
      `- Their reading and writing level (${ctx.level}) is only the starting default. It has not been measured yet. Begin simple, notice how they actually write, and adjust.`,
    );
  }

  if (ctx.typicalReplyWords !== null && ctx.sessionsMeasured >= 1) {
    const w = Math.round(ctx.typicalReplyWords);
    if (ctx.typicalReplyWords <= SHORT_REPLY_WORDS) {
      lines.push(
        `- They usually reply in about ${w} words. Short replies from this learner more often mean hard English, slow typing or a shared device than boredom. Make answering easier: offer 2 or 3 choices, ask yes/no or one-word questions, and accept short answers warmly.`,
      );
    } else if (ctx.typicalReplyWords >= FULL_REPLY_WORDS) {
      lines.push(`- They usually write fuller replies (about ${w} words), so open questions work well.`);
    }
  }

  if (ctx.interests) {
    const interests = ctx.interests.length > MAX_INTERESTS_CHARS
      ? `${ctx.interests.slice(0, MAX_INTERESTS_CHARS - 1).trimEnd()}…`
      : ctx.interests;
    lines.push(`- What they care about: ${interests}`);
  }

  const age = describeAge(ctx.lastAt, now);
  if (ctx.lastSummary && age && age.days <= LAST_SESSION_MAX_DAYS) {
    const where = ctx.lastArea ? `${ctx.lastArea}, ` : '';
    lines.push(`- Last session (${where}${age.text}): ${ctx.lastSummary}`);
    if (ctx.nextStep) lines.push(`- A good next step for them: ${ctx.nextStep}`);
    lines.push(
      `- If it fits today's activity, start with one short, friendly line that picks up from last time. If it does not fit, skip it.`,
    );
  }

  if (ctx.interests || (ctx.lastSummary && age && age.days <= LAST_SESSION_MAX_DAYS)) {
    lines.push(`- Use their interests to make examples real, but also offer the next rung up so they are not kept on one topic.`);
  }

  if (lines.length === 0) return '';

  return [
    'LEARNER NOTES (private, for you only — never quote or mention these notes to the learner):',
    ...lines,
  ].join('\n');
}

/** Appends the learner notes to a system prompt. Returns the prompt unchanged
 * when there are no notes. */
export function withLearnerNotes(system: string, notes: string): string {
  return notes ? `${system}\n\n${notes}` : system;
}
