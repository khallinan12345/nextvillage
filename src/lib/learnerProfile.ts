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
import {
  MIN_LEARNER_MESSAGES,
  PROFILE_UPDATE_SYSTEM,
  buildExcerpt,
  buildProfilePatch,
  buildUpdatePrompt,
  learnerMessages,
  parseProfileUpdate,
  sessionSignature,
  type UpdateLearnerProfileInput,
  type UpdateLearnerProfileResult,
} from './learnerProfileCore';

// The pure helpers, types and constants live in learnerProfileCore.ts (shared with the server).
export * from './learnerProfileCore';

// ── Duplicate guard ───────────────────────────────────────────────────────
//
// The update can now be reached from several places for one conversation: the
// page's finish/save button, going idle, switching tab, and leaving the page.
// Each conversation state gets assessed once. The signature is the learner's
// message count plus the start of their latest message, so more writing
// counts as new evidence and the same writing does not.

const inFlight = new Set<string>();
const lastDone = new Map<string, string>();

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

  const excerpt = buildExcerpt(mine);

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
      system: PROFILE_UPDATE_SYSTEM,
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
    const nowDate = new Date();
    const { patch, typicalReplyWords } = buildProfilePatch({
      counters: row, parsed, mine, area: input.area, at: nowDate, now: nowDate,
    });

    const { data, error } = await supabase
      .from('user_personality_baseline')
      .update(patch)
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
