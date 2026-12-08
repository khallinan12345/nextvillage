/**
 * api/assess-leavers.ts
 *
 * Updates the shared learner profile for learners who left without a trace: closed the tab, lost power,
 * ran out of data. The pages assess leavers they can detect (idle, hidden tab, leaving the page); this
 * catches the rest by reading the saved chat from the dashboard table and running the same update.
 *
 * What it does, per run:
 *   1. Asks the database (leaver_sweep_candidates) for each approved learner's latest coaching session that
 *      has been quiet 45+ minutes and is newer than what the profile has recorded.
 *   2. Removes personal details from the learner's messages (same scrubber as /api/chat), then asks the
 *      model for the same small profile nudge the pages ask for.
 *   3. Saves it, but only if the profile row has not changed since it was read, so a page that assessed
 *      the same session in the meantime wins.
 *
 * Idempotent: a session the profile has seen is not returned again. A failed run simply tries again next
 * time. Learners see nothing of this; it never changes what a coach says in the middle of a session.
 *
 * Auth: "Authorization: Bearer $CRON_SECRET" (Vercel cron) or "x-cron-secret: $CRON_SECRET" (manual).
 * Query: ?limit=N   learners to assess this run (default 15, max 40)
 *        ?dry=1     list who would be assessed; calls no model and writes nothing
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, CRON_SECRET
 */

import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from './_lib/vercelTypes';
import { logApiCost } from "../lib/api-cost-logger.js";
import { fetchFirstName, scrubMessagesPII } from "./_lib/piiScrubbing.js";
import { PROFILE_UPDATE_SYSTEM } from "../src/lib/learnerProfileCore.js";
import {
  IDLE_MINUTES,
  LOOKBACK_DAYS,
  assessLeaver,
  type LeaverCandidate,
  type LeaverProfileRow,
} from "../src/lib/leaverSweep.js";

// Haiku 5.5: the same cheap model the pages' profile update runs on. It rejects `effort`, so none is sent,
// and no temperature is sent either.
const MODEL = "claude-haiku-5-5";
const TIME_BUDGET_MS = 240_000; // inside Vercel's 5 minute limit

// Admin and facilitator accounts are never assessed (same list as api/assess-monthly.ts).
const EXCLUDED_USER_IDS = new Set([
  "0e738663-a70e-4fd3-9ba6-718c02e116c2",
  "8b3f70dc-e5d0-4eb0-af7d-ec6181968213",
  "5d5e0486-e768-4c5d-ba63-d1e4570a352d",
  "40e9daa6-7ec1-49a9-9be7-814a3d607d86",
  "73da14c1-e49a-4410-9390-6fe069fd7528",
  "f6157a9d-5ffd-4058-b0b3-af3ea897d876",
]);

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

type DbCandidate = LeaverCandidate & { dashboard_id: string; turns: number };

async function callModel(prompt: string, userId: string): Promise<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      // Room for the model's own thinking AND the answer: Haiku 5.5 can think before it replies, and with
      // 800 every call ran out of tokens before writing the JSON (13 of 13 on the first run).
      max_tokens: 4000,
      system: PROFILE_UPDATE_SYSTEM,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Anthropic API error ${response.status}: ${JSON.stringify(err.error ?? err)}`);
  }
  const data = await response.json();
  logApiCost({ source: "assess_leavers", model: MODEL, action: "profile_update", usage: data.usage, user_id: userId });
  // The answer is the text block, which is not always first (a thinking block can come before it).
  const blocks: { type?: string; text?: string }[] = data.content ?? [];
  const text = blocks.find((b) => b?.type === "text")?.text ?? "";
  if (!text.trim() || data.stop_reason === "max_tokens") {
    console.warn(`[assess-leavers] model reply problem: stop_reason=${data.stop_reason} blocks=${blocks.map((b) => b?.type).join(",") || "none"} output_tokens=${data.usage?.output_tokens}`);
  }
  return text;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const cronSecret = process.env.CRON_SECRET;
  const isVercelCron = !!cronSecret && req.headers["authorization"] === `Bearer ${cronSecret}`;
  const isManual = !!cronSecret && req.headers["x-cron-secret"] === cronSecret;
  if (!isVercelCron && !isManual) return res.status(401).json({ error: "Unauthorized" });

  const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 15));
  const dry = req.query.dry === "1";
  const started = Date.now();

  const { data: found, error: findErr } = await supabase.rpc("leaver_sweep_candidates", {
    p_idle_minutes: IDLE_MINUTES,
    p_lookback_days: LOOKBACK_DAYS,
    // Ask for a few extra: the excluded accounts are dropped below, and if they were counted inside the
    // database's limit they would sit in the queue forever and take slots from real learners.
    p_limit: Math.min(100, limit + EXCLUDED_USER_IDS.size),
  });
  if (findErr) return res.status(500).json({ error: findErr.message });

  const candidates = ((found ?? []) as DbCandidate[])
    .filter((c) => !EXCLUDED_USER_IDS.has(c.user_id))
    .slice(0, limit);
  if (dry) {
    return res.status(200).json({
      dry: true,
      would_assess: candidates.map((c) => ({ user_id: c.user_id, ended_at: c.ended_at, turns: c.turns, activity: c.category_activity })),
    });
  }
  if (!candidates.length) return res.status(200).json({ assessed: 0, skipped: {}, errors: [] });

  const { data: chats, error: chatErr } = await supabase
    .from("dashboard").select("id, chat_history").in("id", candidates.map((c) => c.dashboard_id));
  if (chatErr) return res.status(500).json({ error: chatErr.message });
  const chatById = new Map((chats ?? []).map((r: { id: string; chat_history: string | null }) => [r.id, r.chat_history]));

  const { data: rows, error: rowErr } = await supabase
    .from("user_personality_baseline")
    .select("user_id, communication_strategy, learning_strategy, communication_level, sessions_measured, typical_reply_words, last_session_at, last_session_area")
    .in("user_id", candidates.map((c) => c.user_id));
  if (rowErr) return res.status(500).json({ error: rowErr.message });
  const rowByUser = new Map((rows ?? []).map((r: LeaverProfileRow & { user_id: string }) => [r.user_id, r]));

  let assessed = 0;
  const skipped: Record<string, number> = {};
  const errors: string[] = [];

  for (const c of candidates) {
    if (Date.now() - started > TIME_BUDGET_MS) break;
    try {
      const row = rowByUser.get(c.user_id) ?? null;
      const result = await assessLeaver(c, chatById.get(c.dashboard_id), row, {
        scrub: async (messages, userId) => {
          const firstName = await fetchFirstName(userId, supabaseUrl, supabaseKey);
          return scrubMessagesPII(messages, firstName, "strict");
        },
        callModel,
      });
      if (result.status === "skipped") {
        skipped[result.reason] = (skipped[result.reason] ?? 0) + 1;
        continue;
      }

      // Save only if nobody updated the profile since we read it (a page may have assessed this very
      // session meanwhile). The check is on last_session_at, which every write moves.
      let q = supabase.from("user_personality_baseline").update(result.patch).eq("user_id", c.user_id);
      q = row?.last_session_at ? q.eq("last_session_at", row.last_session_at) : q.is("last_session_at", null);
      const { data: saved, error: saveErr } = await q.select("user_id");
      if (saveErr) throw new Error(`Saving profile failed: ${saveErr.message}`);
      if (!saved || saved.length === 0) { skipped.profile_changed = (skipped.profile_changed ?? 0) + 1; continue; }
      assessed++;
    } catch (err) {
      errors.push(`${c.user_id.slice(0, 8)} ${(err as Error).message}`);
    }
  }

  return res.status(200).json({ assessed, skipped, errors, candidates: candidates.length });
}
