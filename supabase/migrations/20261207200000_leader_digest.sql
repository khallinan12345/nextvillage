-- Leader digest: which of my learners may need a nudge, and what we last noted about them.
--
-- Mentors drive persistence and leaders have little time, so this gives a leader one short list instead of
-- a hunt through dashboards. It only reads; nothing is sent to anyone.
--
-- Three groups, each for approved students and learners in the caller's own organization:
--   slipping      came back at least once (2+ active days), then went quiet for 10 to 60 days
--   one_and_done  active on a single day, now quiet for 7 to 90 days
--   not_started   approved at least 7 days ago and has done nothing yet
--
-- "Active" means an engaged session in learner_sessions (sent a message, finished or was scored), not a
-- page that was only opened. Each learner also carries the one-line "last session" note from the shared
-- learner profile when it is under 60 days old. That line is written by the AI from the learner's own
-- messages, with an instruction to leave out names and private matters, so the page shows it as an AI note.
--
-- Who can call it: approved platform administrators (for an organization they name), site leaders,
-- leaders, teachers and facilitators (their OWN organization only; p_org is ignored). Anyone else gets
-- an error. Same rule as get_org_progress_report. The Oloibiri records count as one site (site_org_id).

CREATE OR REPLACE FUNCTION public.get_leader_digest(p_org uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  me     record;
  org    uuid;
  result jsonb;
BEGIN
  SELECT role::text AS role, membership_status, organization_id, city INTO me FROM profiles WHERE id = auth.uid();
  IF me.role IS NULL OR me.membership_status IS DISTINCT FROM 'approved'
     OR me.role NOT IN ('platform_administrator', 'site_leader', 'leader', 'teacher', 'facilitator') THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  IF me.role = 'platform_administrator' THEN
    org := site_org_id(p_org, NULL);
    IF org IS NULL THEN RAISE EXCEPTION 'choose an organization'; END IF;
  ELSE
    org := site_org_id(me.organization_id, me.city);   -- the caller's own organization; p_org is ignored
    IF org IS NULL THEN RAISE EXCEPTION 'you are not in an organization'; END IF;
  END IF;

  WITH learners AS (
    SELECT p.id, p.name, p.created_at
      FROM profiles p
     WHERE p.role::text IN ('student', 'learner') AND p.membership_status = 'approved'
       AND site_org_id(p.organization_id, p.city) = org
  ), act AS (
    SELECT ls.user_id::text AS uid,
           count(DISTINCT ls.started_at::date) AS active_days,
           max(coalesce(ls.ended_at, ls.started_at)) AS last_active
      FROM learner_sessions ls
      JOIN learners l ON l.id::text = ls.user_id::text
     WHERE ls.engaged
     GROUP BY ls.user_id::text
  ), base AS (
    SELECT l.id, l.name, l.created_at, a.active_days, a.last_active,
           floor(extract(epoch FROM (now() - a.last_active)) / 86400)::int AS days_quiet,
           CASE WHEN b.last_session_summary IS NOT NULL AND b.last_session_at >= now() - interval '60 days'
                THEN b.last_session_summary END AS last_line,
           CASE WHEN b.last_session_summary IS NOT NULL AND b.last_session_at >= now() - interval '60 days'
                THEN b.last_session_area END AS last_area,
           CASE WHEN b.last_session_summary IS NOT NULL AND b.last_session_at >= now() - interval '60 days'
                THEN b.last_session_at END AS last_line_at
      FROM learners l
      LEFT JOIN act a ON a.uid = l.id::text
      LEFT JOIN user_personality_baseline b ON b.user_id::text = l.id::text
  ), classed AS (
    SELECT base.*,
           CASE
             WHEN active_days IS NULL AND created_at < now() - interval '7 days' THEN 'not_started'
             WHEN active_days = 1 AND last_active < now() - interval '7 days'
                  AND last_active >= now() - interval '90 days' THEN 'one_and_done'
             WHEN active_days >= 2 AND last_active < now() - interval '10 days'
                  AND last_active >= now() - interval '60 days' THEN 'slipping'
           END AS grp
      FROM base
  )
  SELECT jsonb_build_object(
           'org', (SELECT o.name FROM organizations o WHERE o.id = org),
           'generated_at', now(),
           'counts', jsonb_build_object(
             'learners',     count(*),
             'active_14d',   count(*) FILTER (WHERE last_active >= now() - interval '14 days'),
             'slipping',     count(*) FILTER (WHERE grp = 'slipping'),
             'one_and_done', count(*) FILTER (WHERE grp = 'one_and_done'),
             'not_started',  count(*) FILTER (WHERE grp = 'not_started')),
           'learners', coalesce(jsonb_agg(
             jsonb_build_object(
               'name', name, 'group', grp, 'active_days', coalesce(active_days, 0),
               'days_quiet', days_quiet, 'last_active', last_active,
               'last_session_line', last_line, 'last_session_area', last_area, 'last_session_at', last_line_at)
             ORDER BY CASE grp WHEN 'slipping' THEN 1 WHEN 'one_and_done' THEN 2 ELSE 3 END,
                      CASE WHEN grp = 'slipping' THEN -active_days ELSE 0 END,
                      days_quiet NULLS LAST, name
           ) FILTER (WHERE grp IS NOT NULL), '[]'::jsonb))
    INTO result
    FROM classed;

  RETURN result;
END;
$$;

-- Signed-in callers get EXECUTE back below; the function itself refuses anyone who is not an approved leader.
REVOKE ALL ON FUNCTION public.get_leader_digest(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_leader_digest(uuid) TO authenticated, service_role;
