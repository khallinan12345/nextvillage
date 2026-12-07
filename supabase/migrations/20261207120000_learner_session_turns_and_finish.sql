-- Session length (in turns) and whether the learner finished, for every session.
--
-- Phase 0 of the learner-personalization strategy needs to tell a short visit that FINISHED a
-- task from one where the learner LEFT mid-task. The data is already stored: every dashboard
-- row keeps its chat (a JSON array of {role, timestamp, ...}) and a progress state, and every
-- AI Playground chat keeps its messages. So no new tables or app changes are needed. This adds
-- four columns to the end of the learner_sessions view and one admin-only report.
--
--   turns     learner messages in the session (role = 'user')
--   finished  dashboard sessions: progress = 'completed'. NULL for AI Playground, which has no
--             notion of finishing.
--   ended_at  timestamp of the last message (dashboard sessions only; NULL otherwise)
--   engaged   the learner actually did something: sent at least one message, completed the
--             activity (generation tools finish without a chat), or has a score (older rows were
--             scored before chats were stored). Many dashboard rows exist with no chat, no score
--             and not completed (a page opened, a certification started); those are not engaged,
--             and return metrics ignore them.
--
-- A dashboard row is one ACTIVITY, so a learner who returns to the same activity extends the
-- same row; "session" here means activity, as everywhere else on learner_sessions.
--
-- Existing columns keep their order and meaning (columns are only appended), and the view keeps
-- its grants: service_role only, no anon/authenticated access.

CREATE OR REPLACE FUNCTION public.chat_user_turns(chat text)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  IF chat IS NULL OR left(chat, 1) <> '[' THEN
    RETURN 0;
  END IF;
  RETURN (SELECT count(*)::int FROM jsonb_array_elements(chat::jsonb) e WHERE e ->> 'role' = 'user');
EXCEPTION WHEN OTHERS THEN
  RETURN 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.last_message_at(chat text)
RETURNS timestamptz
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  ts text;
BEGIN
  IF chat IS NULL OR left(chat, 1) <> '[' THEN
    RETURN NULL;
  END IF;
  ts := (chat::jsonb -> -1) ->> 'timestamp';
  IF ts IS NULL OR ts !~ '^\d{4}-\d{2}-\d{2}' THEN
    RETURN NULL;
  END IF;
  RETURN ts::timestamptz;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

-- anon/authenticated are auto-granted on new functions here: revoke per role, grant back to the
-- service role only. Only the view (service_role) calls them.
REVOKE ALL ON FUNCTION public.chat_user_turns(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_user_turns(text) TO service_role;
REVOKE ALL ON FUNCTION public.last_message_at(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.last_message_at(text) TO service_role;

CREATE OR REPLACE VIEW public.learner_sessions AS
  SELECT d.user_id,
         COALESCE(public.first_message_at(d.chat_history::text), d.created_at) AS started_at,
         COALESCE(m.area, 'unmapped') AS area,
         'dashboard'::text AS source,
         public.chat_user_turns(d.chat_history::text) AS turns,
         (d.progress = 'completed') AS finished,
         public.last_message_at(d.chat_history::text) AS ended_at,
         (public.chat_user_turns(d.chat_history::text) > 0
            OR d.progress = 'completed'
            OR d.certification_evaluation_score IS NOT NULL) AS engaged
  FROM public.dashboard d
  LEFT JOIN public.session_area_map m ON m.category_activity = d.category_activity
  WHERE NOT public.dashboard_row_is_placeholder(d)
  UNION ALL
  SELECT c.user_id,
         c.created_at,
         'ai_playground'::text,
         'playground'::text,
         (SELECT count(*)::int FROM jsonb_array_elements(c.messages) e WHERE e ->> 'role' = 'user'),
         NULL::boolean,
         NULL::timestamptz,
         EXISTS (SELECT 1 FROM jsonb_array_elements(c.messages) e WHERE e ->> 'role' = 'user')
  FROM public.ai_playground_chats c
  WHERE jsonb_typeof(c.messages) = 'array' AND jsonb_array_length(c.messages) > 0;

-- Return report for platform and site administrators: per month of first ENGAGED session, how many
-- learners came back, and how the first session went. Definitions (distinct active days):
--   returned_7d   a session on a later day within 7 days of the first
--   active_w4      a session 22 to 35 days after the first (counted for learners >= 35 days old)
--   active_w12     a session 78 to 91 days after the first (counted for learners >= 91 days old)
--   reached_2_days / reached_5_days   learners with at least that many distinct active days
--   first_*        the learner's FIRST session: median turns, and how many finished or left
--                  (first_unknown = AI Playground, which has no finish state)
CREATE OR REPLACE FUNCTION public.get_return_cohorts()
RETURNS TABLE (
  cohort_month date,
  learners integer,
  returned_7d integer,
  eligible_w4 integer,
  active_w4 integer,
  eligible_w12 integer,
  active_w12 integer,
  reached_2_days integer,
  reached_5_days integer,
  first_median_turns numeric,
  first_finished integer,
  first_left integer,
  first_unknown integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me_role text;
  me_status text;
BEGIN
  SELECT role::text, membership_status INTO me_role, me_status FROM profiles WHERE id = auth.uid();
  IF me_role IS NULL OR me_status IS DISTINCT FROM 'approved'
     OR me_role NOT IN ('platform_administrator', 'site_administrator') THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN QUERY
  WITH enrolled AS (
    SELECT id FROM profiles
    WHERE role::text IN ('student', 'learner') AND membership_status = 'approved' AND merged_into IS NULL
  ),
  s AS (
    SELECT ls.user_id, ls.started_at, ls.started_at::date AS d, ls.turns, ls.finished
    FROM learner_sessions ls JOIN enrolled e ON e.id = ls.user_id
    WHERE ls.engaged
  ),
  first_s AS (
    SELECT DISTINCT ON (user_id) user_id, d AS first_d, turns AS f_turns, finished AS f_fin
    FROM s ORDER BY user_id, started_at
  ),
  agg AS (
    SELECT f.user_id, f.first_d, f.f_turns, f.f_fin,
           count(DISTINCT s.d) AS days,
           bool_or(s.d > f.first_d AND s.d <= f.first_d + 7) AS d7,
           bool_or(s.d BETWEEN f.first_d + 22 AND f.first_d + 35) AS w4,
           bool_or(s.d BETWEEN f.first_d + 78 AND f.first_d + 91) AS w12
    FROM first_s f JOIN s USING (user_id)
    GROUP BY f.user_id, f.first_d, f.f_turns, f.f_fin
  )
  SELECT date_trunc('month', a.first_d)::date,
         count(*)::int,
         (count(*) FILTER (WHERE a.d7))::int,
         (count(*) FILTER (WHERE a.first_d <= current_date - 35))::int,
         (count(*) FILTER (WHERE a.w4 AND a.first_d <= current_date - 35))::int,
         (count(*) FILTER (WHERE a.first_d <= current_date - 91))::int,
         (count(*) FILTER (WHERE a.w12 AND a.first_d <= current_date - 91))::int,
         (count(*) FILTER (WHERE a.days >= 2))::int,
         (count(*) FILTER (WHERE a.days >= 5))::int,
         (percentile_cont(0.5) WITHIN GROUP (ORDER BY a.f_turns))::numeric,
         (count(*) FILTER (WHERE a.f_fin IS TRUE))::int,
         (count(*) FILTER (WHERE a.f_fin IS FALSE))::int,
         (count(*) FILTER (WHERE a.f_fin IS NULL))::int
  FROM agg a
  GROUP BY 1
  ORDER BY 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_return_cohorts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_return_cohorts() TO authenticated, service_role;
