// src/lib/leaverSweep.ts
//
// The part of the "closed-tab leavers" sweep that decides things (no I/O).
//
// Most learners do not press save: they close the tab or the power goes. The
// page-side triggers (idle, hidden tab, leaving the page) catch some of them,
// but a closed tab or a dead phone fires nothing. This sweep runs on a schedule
// (api/assess-leavers.ts), finds each learner's latest finished session that
// the profile has not seen, and runs the same update the pages run.
//
// Which sessions: only the coaching pages that update the profile themselves.
// Certification pages are assessments and are deliberately not here.

import {
  MIN_LEARNER_MESSAGES,
  buildExcerpt,
  buildProfilePatch,
  buildUpdatePrompt,
  learnerMessages,
  parseModelJson,
  parseProfileUpdate,
  type ProfileCounters,
  type SessionMessage,
} from './learnerProfileCore.js'; // explicit .js: the server (api/assess-leavers.ts) loads this file as native ESM

/** A session counts as left once nothing has been written for this long. */
export const IDLE_MINUTES = 45;
/** Sessions older than this are not picked up (the digest ignores older notes too). */
export const LOOKBACK_DAYS = 60;

/** The area label each coaching page stores with its summary (same text the page passes). */
export function areaFor(activity: string | null | undefined, categoryActivity: string | null | undefined): string | null {
  if (categoryActivity === 'AI Learning') return 'AI Learning';
  if (categoryActivity === 'Skills') return 'AI Ready Skills';
  switch (activity) {
    case 'english_skills': return 'English Skills';
    case 'math_skills': return 'Math Skills';
    case 'science_skills': return 'Science Skills';
    case 'ai_ambassadors': return 'AI Ambassadors';
    default: return null;
  }
}

/** dashboard.chat_history is a JSON array stored as text. Anything else is no chat. */
export function parseChatHistory(text: string | null | undefined): SessionMessage[] {
  if (typeof text !== 'string' || !text.trimStart().startsWith('[')) return [];
  try {
    const arr = JSON.parse(text);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((m) => m && typeof m.role === 'string' && typeof m.content === 'string')
      .map((m) => ({ role: m.role, content: m.content }));
  } catch {
    return [];
  }
}

/** The stored profile columns the update needs. */
export interface LeaverProfileRow extends ProfileCounters {
  communication_strategy: any;
  learning_strategy: any;
  communication_level: number | null;
}

export interface LeaverCandidate {
  user_id: string;
  activity: string | null;
  category_activity: string | null;
  /** When the learner's last message was written. */
  ended_at: string;
}

export type LeaverResult =
  | { status: 'updated'; patch: Record<string, unknown>; area: string; levelBefore: number; levelAfter: number }
  | { status: 'skipped'; reason: string };

export interface AssessLeaverDeps {
  /** Removes personal details from the learner's messages before any model sees them. */
  scrub: (messages: SessionMessage[], userId: string) => Promise<SessionMessage[]>;
  /** One model call; returns the reply text. */
  callModel: (prompt: string, userId: string) => Promise<string>;
  now?: Date;
}

/**
 * Works out the profile update for one learner's finished session. Does not
 * write anything: the caller saves `patch` (and only if the row has not changed
 * since it was read, so a page that assessed the same session meanwhile wins).
 */
export async function assessLeaver(
  candidate: LeaverCandidate,
  chatHistory: string | null | undefined,
  row: LeaverProfileRow | null | undefined,
  deps: AssessLeaverDeps,
): Promise<LeaverResult> {
  const area = areaFor(candidate.activity, candidate.category_activity);
  if (!area) return { status: 'skipped', reason: 'not_a_coaching_page' };
  if (!row) return { status: 'skipped', reason: 'no_profile' };
  if (!row.communication_strategy && !row.learning_strategy) return { status: 'skipped', reason: 'no_profile' };

  const mine = learnerMessages(parseChatHistory(chatHistory));
  if (mine.length < MIN_LEARNER_MESSAGES) return { status: 'skipped', reason: 'too_few_messages' };

  const endedAt = new Date(candidate.ended_at);
  if (!Number.isFinite(endedAt.getTime())) return { status: 'skipped', reason: 'bad_time' };

  const levelBefore = typeof row.communication_level === 'number' ? row.communication_level : 1;
  const scrubbed = await deps.scrub(mine.map((content) => ({ role: 'user', content })), candidate.user_id);
  const excerpt = buildExcerpt(learnerMessages(scrubbed));

  const reply = await deps.callModel(
    buildUpdatePrompt({
      area,
      communicationStrategy: row.communication_strategy,
      learningStrategy: row.learning_strategy,
      communicationLevel: levelBefore,
      excerpt,
    }),
    candidate.user_id,
  );
  const parsed = parseProfileUpdate(parseModelJson(reply), levelBefore);
  if (!parsed) return { status: 'skipped', reason: 'bad_model_reply' };

  const { patch } = buildProfilePatch({
    counters: row, parsed, mine, area, at: endedAt, now: deps.now,
  });
  return { status: 'updated', patch, area, levelBefore, levelAfter: parsed.communicationLevel };
}
