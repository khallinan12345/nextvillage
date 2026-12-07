// src/lib/sessionSignals.ts
//
// Phase 2 of learner personalization: adapt WITHIN a session.
//
// learnerContext.ts tells a coach who the learner usually is. This file lets the
// coach notice, turn by turn, how THIS conversation is going, using only what is
// already on screen: the learner's own messages. No extra model call, no new
// data, nothing stored.
//
// What it watches, and why it is careful:
//   - Replies getting shorter. In our communities that more often means hard
//     English, slow typing or a shared device than boredom (see the strategy
//     doc), so the coach is told to make answering EASIER (choices, yes/no,
//     voice, Pidgin) and never to remark on it or suggest the learner is bored.
//   - Steady, detailed replies. The coach may raise the challenge one small step,
//     but only if the last answers were also correct: code can measure length,
//     it cannot judge correctness, so that judgement stays with the coach.
//   - Closing. After a few turns the coach is asked to end with one small,
//     concrete next step, which also feeds the next "last time you..." opening.
//
// Not used here, on purpose: reply speed (reading time, a shared device and a
// slow connection make it unreliable) and hint use (kept in page state, not in
// the messages).
//
// Pure functions: no I/O, nothing throws.

export interface SignalMessage {
  role: string;
  content: unknown;
}

export interface SessionSignals {
  /** How many things the learner has written so far. */
  learnerTurns: number;
  /** Words in each learner message, oldest first. */
  words: number[];
  /** Recent replies are much shorter than earlier ones, or just a word or two. */
  shortening: boolean;
  /** Recent replies are detailed and not shrinking. */
  steady: boolean;
}

/** Fewer learner messages than this is too little to read a trend from. */
export const MIN_TURNS_FOR_SIGNALS = 3;
/** From this many learner messages the coach is asked to close with a next step. */
export const MIN_TURNS_FOR_CLOSE = 4;
/** A reply this short or shorter counts as "a word or two". */
export const VERY_SHORT_WORDS = 3;
/** Recent replies must be under this share of earlier ones to count as shrinking. */
export const SHRINK_RATIO = 0.4;
/** The earlier replies must have averaged at least this many words for "shrinking" to mean anything. */
export const MIN_EARLIER_WORDS = 8;
/** A reply this long or longer is "detailed". */
export const DETAILED_WORDS = 12;

function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function analyzeSession(messages: SignalMessage[]): SessionSignals {
  const words = (messages ?? [])
    .filter(m => m && m.role === 'user' && typeof m.content === 'string' && m.content.trim().length > 0)
    .map(m => wordCount(m.content as string));
  const n = words.length;
  if (n < MIN_TURNS_FOR_SIGNALS) return { learnerTurns: n, words, shortening: false, steady: false };

  const lastThree = words.slice(-3);
  const veryShortRun = lastThree.every(w => w <= VERY_SHORT_WORDS);

  let shrinking = false;
  if (n >= 4) {
    const earlier = mean(words.slice(0, n - 2));
    const recent = mean(words.slice(-2));
    shrinking = earlier >= MIN_EARLIER_WORDS && recent <= earlier * SHRINK_RATIO;
  }

  const shortening = shrinking || veryShortRun;
  let steady = false;
  if (!shortening && n >= 4) {
    const earlier = mean(words.slice(0, n - 3));
    steady = lastThree.every(w => w >= DETAILED_WORDS) && mean(lastThree) >= earlier * 0.9;
  }
  return { learnerTurns: n, words, shortening, steady };
}

/**
 * A short private block for the coach, or '' when there is nothing to add. Add
 * it to the END of the system prompt on every turn (it is computed fresh from
 * the messages each time).
 */
export function buildSessionGuidance(signals: SessionSignals): string {
  const lines: string[] = [];

  if (signals.shortening) {
    lines.push(
      `- This learner's replies have become very short. In this community that usually means hard English, slow typing or a shared device, not boredom. Do not mention it or ask whether they are bored. Make the next answer cheaper to give: offer 2 or 3 choices to pick from, or ask a yes/no question, or invite them to answer in whatever way is easiest (voice, or Pidgin if they prefer). Keep your own message short. Once answering feels easy again, gently invite one slightly fuller answer.`,
    );
  } else if (signals.steady) {
    lines.push(
      `- This learner's replies are steady and detailed. If their last two answers were correct and they did not need hints, raise the challenge by one small step instead of repeating the same level. If they were not clearly correct, stay where you are.`,
    );
  }

  if (signals.learnerTurns >= MIN_TURNS_FOR_CLOSE) {
    lines.push(
      `- When the learner is wrapping up, or the activity has reached a natural end, finish with ONE small, concrete thing they could do next time, in one friendly sentence.`,
    );
  }

  if (lines.length === 0) return '';
  return ['THIS SESSION SO FAR (private, for you only — never quote or mention this to the learner):', ...lines].join('\n');
}

/** Appends the guidance to a system prompt. Unchanged when there is nothing to add. */
export function withSessionGuidance(system: string, messages: SignalMessage[]): string {
  const block = buildSessionGuidance(analyzeSession(messages));
  return block ? `${system}\n\n${block}` : system;
}
