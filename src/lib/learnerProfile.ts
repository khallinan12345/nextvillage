// src/lib/learnerProfile.ts
//
// The ONE step that updates a learner's shared profile after a session.
//
// Before this file, AI Learning, AI Ready Skills and English Skills each kept
// their own copy of the same prompt and save logic. Every other page read the
// profile but never changed it. Now all pages can call updateLearnerProfile()
// with the session's messages and get the same behaviour.
//
// What it records on user_personality_baseline:
//   - communication_strategy / learning_strategy: nudged, never rewritten
//   - communication_level (0-3): moves at most one step per session
//   - level_source: 'seed' until this step has assessed the learner once, then
//     'measured'. This lets the coach tell "not measured yet" from "measured
//     at level 1".
//   - typical_reply_words: running average of words per learner message,
//     computed here, not by the model
//   - last_session_summary / next_step: one short line each, for a later
//     "last time you..." opening
//
// It never throws. A failure is logged and skipped so a profile update can
// never affect what the learner sees.

import { supabase } from './supabaseClient';
import { chatJSON } from './chatClient';

/** Fewer learner messages than this is too little evidence to judge. */
export const MIN_LEARNER_MESSAGES = 3;
const MAX_EXCERPT_MESSAGES = 12;
const MAX_SUMMARY_CHARS = 240;
const MAX_NEXT_STEP_CHARS = 160;
const MAX_LEVEL = 3;

export type LevelSource = 'seed' | 'measured';

export interface SessionMessage {
  role: string;
  content: string;
}

export interface UpdateLearnerProfileInput {
  userId: string;
  /** Routes the model call in /api/chat (e.g. 'AILearningPage'). */
  page: string;
  /** Human-readable area stored with the summary (e.g. 'AI Learning'). */
  area: string;
  messages: SessionMessage[];
  /** Optional. The stored strategies are used when present; these are the fallback. */
  communicationStrategy?: any;
  learningStrategy?: any;
  communicationLevel: number;
}

export interface UpdateLearnerProfileResult {
  communicationStrategy: any;
  learningStrategy: any;
  communicationLevel: number;
  levelSource: 'measured';
  typicalReplyWords: number | null;
  lastSessionSummary: string | null;
  nextStep: string | null;
  changes: string;
}

// ── Pure helpers (unit-tested) ────────────────────────────────────────────

export function learnerMessages(messages: SessionMessage[]): string[] {
  return messages
    .filter(m => m.role === 'user' && typeof m.content === 'string' && m.content.trim().length > 0)
    .map(m => m.content.trim());
}

export function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Median words per learner message. Null when there are no messages. The
 * median ignores the odd very long paste. */
export function medianReplyWords(messages: string[]): number | null {
  if (messages.length === 0) return null;
  const counts = messages.map(wordCount).sort((a, b) => a - b);
  const mid = Math.floor(counts.length / 2);
  const median = counts.length % 2 ? counts[mid] : (counts[mid - 1] + counts[mid]) / 2;
  return Math.round(median * 10) / 10;
}

/** Folds this session's median into the running average. The first session
 * sets it; later sessions each count the same, so it follows the learner
 * without jumping on one odd session. */
export function blendReplyWords(
  previous: number | null | undefined,
  sessionsSoFar: number,
  observed: number | null,
): number | null {
  if (observed === null) return previous ?? null;
  if (previous === null || previous === undefined || sessionsSoFar <= 0) return observed;
  const blended = (previous * sessionsSoFar + observed) / (sessionsSoFar + 1);
  return Math.round(blended * 10) / 10;
}

/** Keeps the level inside 0-3 and moves it at most one step from where it was.
 * The prompt asks for this too, but a model can ignore it, so we enforce it. */
export function clampLevel(current: number, proposed: unknown): number {
  const start = Math.max(0, Math.min(MAX_LEVEL, Math.round(Number.isFinite(current) ? current : 1)));
  const p = typeof proposed === 'number' && Number.isFinite(proposed) ? Math.round(proposed) : start;
  const stepped = Math.max(start - 1, Math.min(start + 1, p));
  return Math.max(0, Math.min(MAX_LEVEL, stepped));
}

function cleanLine(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const t = value.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function isStrategy(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Validates the model's JSON. Returns null when the two strategies are
 * missing, so a bad reply never overwrites a good profile. */
export function parseProfileUpdate(
  raw: any,
  currentLevel: number,
): Omit<UpdateLearnerProfileResult, 'typicalReplyWords' | 'levelSource'> | null {
  if (!raw || !isStrategy(raw.communication_strategy) || !isStrategy(raw.learning_strategy)) return null;
  return {
    communicationStrategy: raw.communication_strategy,
    learningStrategy: raw.learning_strategy,
    communicationLevel: clampLevel(currentLevel, raw.communication_level),
    lastSessionSummary: cleanLine(raw.last_session_summary, MAX_SUMMARY_CHARS),
    nextStep: cleanLine(raw.next_step, MAX_NEXT_STEP_CHARS),
    changes: cleanLine(raw.changes_made, 300) ?? '',
  };
}

export function buildUpdatePrompt(input: {
  area: string;
  communicationStrategy: any;
  learningStrategy: any;
  communicationLevel: number;
  excerpt: string;
}): string {
  const cs = input.communicationStrategy;
  const ls = input.learningStrategy;
  return `You are a personality and learning assessment expert. You are making SMALL INCREMENTAL UPDATES to an existing learner profile based on evidence from a single new learning session. Do NOT rewrite or overhaul the profile — only nudge individual fields if the session provides clear evidence that the current value no longer fits.

CURRENT PROFILE:
Communication Strategy:
- preferred_tone: "${cs?.preferred_tone ?? 'not set'}"
- interaction_style: "${cs?.interaction_style ?? 'not set'}"
- detail_level: "${cs?.detail_level ?? 'not set'}"
- recommendations: ${JSON.stringify(cs?.recommendations ?? [])}

Learning Strategy:
- learning_style: "${ls?.learning_style ?? 'not set'}"
- motivation_approach: "${ls?.motivation_approach ?? 'not set'}"
- pacing_preference: "${ls?.pacing_preference ?? 'not set'}"
- recommendations: ${JSON.stringify(ls?.recommendations ?? [])}

Current communication_level: ${input.communicationLevel} (scale 0–3)
  0 = Pre-literate / Very Basic — single words, fragments, errors that obscure meaning
  1 = Emerging — simple short sentences, frequent errors but meaning recoverable
  2 = Developing — multi-sentence responses, errors present but clear, growing vocabulary
  3 = Proficient — well-structured, complex ideas expressed clearly, mostly correct grammar

NEW SESSION (${input.area}) — LEARNER MESSAGES ONLY:
${input.excerpt}

TASK:
1. For communication_strategy and learning_strategy: nudge individual fields only if this session provides clear new or contradictory evidence.
2. For communication_level: assess the TYPICAL writing quality across these messages (not the best or worst example). Move by at most 1 in either direction. Raise it if the messages consistently show clearer structure, more complete sentences or richer vocabulary than the current level describes; lower it if they consistently show more fragmented or error-heavy writing. Leave it unchanged if the evidence is mixed or matches the current level. A short reply is NOT a reason to lower the level: it can mean hard English, slow typing or a shared device.
3. Write last_session_summary: one sentence (under 30 words) saying what the learner worked on, in plain words. Do not include names, health, family, legal or money matters, or anything that reads like a private disclosure.
4. Write next_step: one small, concrete thing the learner could do next time (under 25 words).

RULES:
- Change a text field only if this session clearly shows the current value is wrong or incomplete.
- For recommendations arrays: add 1 new item if clearly supported, remove 1 if clearly contradicted, or leave unchanged. Never replace the whole array.
- If unsure about any field, return the existing value unchanged.

Respond ONLY with valid JSON in this exact format (no extra fields, no commentary):
{
  "communication_strategy": { "preferred_tone": "", "interaction_style": "", "detail_level": "", "recommendations": [] },
  "learning_strategy": { "learning_style": "", "motivation_approach": "", "pacing_preference": "", "recommendations": [] },
  "communication_level": <integer 0-3>,
  "last_session_summary": "",
  "next_step": "",
  "changes_made": "<one sentence on what changed and why, or 'No changes — existing profile confirmed by this session'>"
}`;
}

/** An update inside this window, in the same area, continues one sitting and
 * is not counted as another session. */
export const SAME_SITTING_MINUTES = 30;

export function isSameSitting(
  lastAt: string | null | undefined,
  lastArea: string | null | undefined,
  area: string,
  now: Date,
): boolean {
  if (!lastAt || lastArea !== area) return false;
  const t = new Date(lastAt).getTime();
  if (!Number.isFinite(t)) return false;
  const minutes = (now.getTime() - t) / 60_000;
  return minutes >= 0 && minutes < SAME_SITTING_MINUTES;
}

// ── Duplicate guard ───────────────────────────────────────────────────────
//
// The update can now be reached from several places for one conversation: the
// page's finish/save button, going idle, switching tab, and leaving the page.
// Each conversation state gets assessed once. The signature is the learner's
// message count plus the start of their latest message, so more writing
// counts as new evidence and the same writing does not.

const inFlight = new Set<string>();
const lastDone = new Map<string, string>();

export function sessionSignature(userId: string, mine: string[]): string {
  const last = mine[mine.length - 1] ?? '';
  return `${userId}|${mine.length}|${last.length}|${last.slice(0, 40)}`;
}

/** For tests: forget what has been assessed. */
export function resetProfileUpdateGuard(): void {
  inFlight.clear();
  lastDone.clear();
}

// ── The update step ───────────────────────────────────────────────────────

/**
 * Runs the shared profile update for one finished session. Returns the new
 * values so the page can refresh its own state, or null when it skipped
 * (too few messages, no profile yet, a bad model reply or a failed save).
 */
export async function updateLearnerProfile(
  input: UpdateLearnerProfileInput,
): Promise<UpdateLearnerProfileResult | null> {
  const mine = learnerMessages(input.messages);
  if (mine.length < MIN_LEARNER_MESSAGES) return null;
  const signature = sessionSignature(input.userId, mine);
  if (inFlight.has(signature) || lastDone.get(input.userId) === signature) return null;
  inFlight.add(signature);

  const excerpt = mine
    .slice(-MAX_EXCERPT_MESSAGES)
    .map((m, i) => `[Turn ${i + 1}] ${m}`)
    .join('\n\n');

  try {
    // The stored row is the source of truth for the strategies and the running
    // numbers, so a page that never loaded them (or loaded them long ago, before
    // another page updated them) still updates correctly.
    const { data: row } = await supabase
      .from('user_personality_baseline')
      .select('communication_strategy, learning_strategy, sessions_measured, typical_reply_words, last_session_at, last_session_area')
      .eq('user_id', input.userId)
      .maybeSingle();
    const communicationStrategy = row?.communication_strategy ?? input.communicationStrategy ?? null;
    const learningStrategy = row?.learning_strategy ?? input.learningStrategy ?? null;
    // No profile yet: the seed on the home page creates one. Nothing to nudge.
    if (!communicationStrategy && !learningStrategy) return null;

    const raw = await chatJSON({
      page: input.page,
      messages: [{
        role: 'user',
        content: buildUpdatePrompt({
          area: input.area,
          communicationStrategy,
          learningStrategy,
          communicationLevel: input.communicationLevel,
          excerpt,
        }),
      }],
      system: 'You are a learner profile expert making careful, evidence-based incremental updates. Return only valid JSON.',
      max_tokens: 800,
      temperature: 0.2,
    });

    const parsed = parseProfileUpdate(raw, input.communicationLevel);
    if (!parsed) {
      console.warn('[learnerProfile] Unexpected response shape — skipping update');
      return null;
    }

    // The running average and session count live on the row, not in page
    // state, so every page blends into the same numbers.
    const counters = row;
    const sessionsSoFar = Math.max(0, Number(counters?.sessions_measured ?? 0));
    const previousWords = counters?.typical_reply_words == null ? null : Number(counters.typical_reply_words);
    const typicalReplyWords = blendReplyWords(previousWords, sessionsSoFar, medianReplyWords(mine));
    const nowDate = new Date();
    const now = nowDate.toISOString();
    // A second look at the same sitting (the learner kept writing after an idle
    // update) refreshes the profile but does not count as another session.
    const sameSitting = isSameSitting(counters?.last_session_at, counters?.last_session_area, input.area, nowDate);
    const sessionsMeasured = sameSitting ? Math.max(1, sessionsSoFar) : sessionsSoFar + 1;

    const { data, error } = await supabase
      .from('user_personality_baseline')
      .update({
        communication_strategy: parsed.communicationStrategy,
        learning_strategy: parsed.learningStrategy,
        communication_level: parsed.communicationLevel,
        level_source: 'measured',
        level_measured_at: now,
        sessions_measured: sessionsMeasured,
        typical_reply_words: typicalReplyWords,
        last_session_summary: parsed.lastSessionSummary,
        last_session_area: input.area,
        last_session_at: now,
        next_step: parsed.nextStep,
        updated_at: now,
      })
      .eq('user_id', input.userId)
      .select('user_id');

    if (error) {
      console.error('[learnerProfile] Failed to save updated profile:', error);
      return null;
    }
    if (!data || data.length === 0) {
      console.warn('[learnerProfile] No profile row to update — skipped');
      return null;
    }

    lastDone.set(input.userId, signature);
    console.log(`[learnerProfile] ${input.area}: level ${input.communicationLevel} → ${parsed.communicationLevel}. ${parsed.changes}`);
    return { ...parsed, levelSource: 'measured', typicalReplyWords };
  } catch (err) {
    console.warn('[learnerProfile] Update skipped due to error:', err);
    return null;
  } finally {
    inFlight.delete(signature);
  }
}
