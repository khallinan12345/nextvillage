-- Learners who close the tab: which finished sessions has the shared learner profile not seen yet?
--
-- Most learners never press save. The pages assess some leavers (idle, hidden tab, leaving the page), but a
-- closed tab or a dead phone fires nothing. api/assess-leavers.ts runs on a schedule, asks this function for
-- the work, and runs the same profile update the pages run.
--
-- For each approved learner with a profile row it returns their LATEST coaching session that:
--   - has at least 3 learner messages,
--   - has been quiet for p_idle_minutes (so a session still going is left alone),
--   - is newer than the last session the profile recorded (a page that already assessed it is skipped).
-- Older sessions of the same learner are not revisited: the profile is a running summary and the latest
-- session is the one that matters.
--
-- Only the coaching pages that update the profile themselves are included (AI Learning, AI Ready Skills,
-- English, Math, Science, AI Ambassadors). Certification pages are assessments and are left out.
--
-- Service role only. It reads other learners' rows, so no signed-in user may call it.

CREATE OR REPLACE FUNCTION public.leaver_sweep_candidates(
  p_idle_minutes int DEFAULT 45,
  p_lookback_days int DEFAULT 60,
  p_limit int DEFAULT 15
)
RETURNS TABLE (
  dashboard_id uuid,
  user_id uuid,
  activity text,
  category_activity text,
  ended_at timestamptz,
  turns int
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cand AS (
    SELECT d.id, d.user_id, d.activity, d.category_activity,
           COALESCE(last_message_at(d.chat_history), d.updated_at) AS ended_at,
           chat_user_turns(d.chat_history) AS turns
      FROM dashboard d
     WHERE NOT dashboard_row_is_placeholder(d.*)
       AND d.updated_at >= now() - make_interval(days => GREATEST(p_lookback_days, 1))
       AND (d.category_activity IN ('AI Learning', 'Skills')
            OR d.activity IN ('english_skills', 'math_skills', 'science_skills', 'ai_ambassadors'))
  ), latest AS (
    SELECT DISTINCT ON (c.user_id) c.*
      FROM cand c
     WHERE c.turns >= 3
     ORDER BY c.user_id, c.ended_at DESC
  )
  SELECT l.id, l.user_id, l.activity, l.category_activity, l.ended_at, l.turns
    FROM latest l
    JOIN user_personality_baseline b ON b.user_id = l.user_id
    JOIN profiles p ON p.id = l.user_id AND p.membership_status = 'approved'
   WHERE l.ended_at <= now() - make_interval(mins => GREATEST(p_idle_minutes, 0))
     AND (b.last_session_at IS NULL OR l.ended_at > b.last_session_at + interval '60 seconds')
   ORDER BY l.ended_at DESC
   LIMIT LEAST(GREATEST(p_limit, 1), 100);
$$;

REVOKE ALL ON FUNCTION public.leaver_sweep_candidates(int, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leaver_sweep_candidates(int, int, int) TO service_role;
