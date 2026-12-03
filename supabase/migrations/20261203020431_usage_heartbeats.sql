-- Real active-time tracking, to replace the page_exit seconds_on_page estimate (usePageTracking.ts),
-- which turned out unusable: it only stops counting when a learner navigates to a new page, so a tab
-- left open and walked away from racks up hours or even days of fake "time on page." Checked 2 Dec
-- 2026: median real page visit is 22 seconds, but 2.7% of page_exit rows (abandoned tabs) accounted
-- for 91% of the total seconds_on_page across 60 days.
--
-- Instead, the client (useActiveTimeTracking.ts) sends a heartbeat roughly every 30 seconds, only while
-- the tab is visible AND the learner has touched the mouse/keyboard/screen in the last minute. Active
-- time for a date range is then the sum of the gaps between consecutive heartbeats, counting only gaps
-- short enough to mean "still here" (p_max_gap_seconds) — a closed laptop, a backgrounded tab, or simply
-- walking away never gets counted, because the next heartbeat (if any) arrives too late to count.
--
-- This measures time actively engaged, which is what "cost per student per hour" and comparing how
-- different organizations actually use the platform (a school doing 2 hours a week vs. 2 hours a day)
-- both need. Tracking starts clean from this migration; the old page_exit numbers are not backfilled
-- into it, since they are not trustworthy.

CREATE TABLE IF NOT EXISTS public.usage_heartbeats (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  logged_at timestamptz NOT NULL DEFAULT now(),
  page      text
);
COMMENT ON TABLE public.usage_heartbeats IS 'One row roughly every 30s while a learner is visibly, actively using the platform. See useActiveTimeTracking.ts. Active-time for a range = sum of gaps between consecutive heartbeats no longer than a cutoff (active_seconds()).';

CREATE INDEX IF NOT EXISTS usage_heartbeats_user_time_idx ON public.usage_heartbeats (user_id, logged_at);

ALTER TABLE public.usage_heartbeats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.usage_heartbeats FROM PUBLIC, anon, authenticated;
GRANT INSERT, SELECT ON TABLE public.usage_heartbeats TO authenticated;
GRANT ALL ON TABLE public.usage_heartbeats TO service_role;

DROP POLICY IF EXISTS usage_heartbeats_insert_own ON public.usage_heartbeats;
CREATE POLICY usage_heartbeats_insert_own ON public.usage_heartbeats
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS usage_heartbeats_select_own ON public.usage_heartbeats;
CREATE POLICY usage_heartbeats_select_own ON public.usage_heartbeats
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Active seconds for one user over [p_start, p_end): sum of consecutive heartbeat gaps no longer than
-- p_max_gap_seconds (default 45s — the ~30s client interval plus slack for timer/network jitter).
-- SECURITY DEFINER so a caller only needs EXECUTE, never raw table access to someone else's heartbeats;
-- callers besides the user themselves are restricted in get_org_usage_report below, not here.
CREATE OR REPLACE FUNCTION public.active_seconds(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz,
  p_max_gap_seconds integer DEFAULT 45
) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  WITH ordered AS (
    SELECT logged_at - lag(logged_at) OVER (ORDER BY logged_at) AS gap
    FROM usage_heartbeats
    WHERE user_id = p_user_id AND logged_at >= p_start AND logged_at < p_end
  )
  SELECT COALESCE(SUM(EXTRACT(EPOCH FROM gap)), 0)
  FROM ordered
  WHERE gap IS NOT NULL AND EXTRACT(EPOCH FROM gap) <= p_max_gap_seconds;
$$;
REVOKE ALL ON FUNCTION public.active_seconds(uuid, timestamptz, timestamptz, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.active_seconds(uuid, timestamptz, timestamptz, integer) TO authenticated, service_role;

-- Monthly active-hours per learner for one organization — same caller/authorization shape as
-- get_org_progress_report (20261019190000_org_progress_report_view.sql): approved site leaders,
-- teachers and facilitators for their OWN organization only; platform administrators for any
-- organization they name. Hours only, nothing about what a learner did or said.
CREATE OR REPLACE FUNCTION public.get_org_usage_report(p_month date DEFAULT NULL, p_org uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me     record;
  org    uuid;
  m      date;
  result jsonb;
BEGIN
  SELECT role::text AS role, membership_status, organization_id, city INTO me FROM profiles WHERE id = auth.uid();
  IF me.role IS NULL OR me.membership_status IS DISTINCT FROM 'approved'
     OR me.role NOT IN ('platform_administrator', 'site_leader', 'teacher', 'facilitator') THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  IF me.role = 'platform_administrator' THEN
    org := site_org_id(p_org, NULL);
    IF org IS NULL THEN RAISE EXCEPTION 'choose an organization'; END IF;
  ELSE
    org := site_org_id(me.organization_id, me.city);
    IF org IS NULL THEN RAISE EXCEPTION 'you are not in an organization'; END IF;
  END IF;

  m := coalesce(date_trunc('month', p_month)::date, (date_trunc('month', now()) - interval '1 month')::date);

  WITH learners AS (
    SELECT p.id, p.name
      FROM profiles p
     WHERE p.role::text IN ('student', 'learner') AND p.membership_status = 'approved'
       AND site_org_id(p.organization_id, p.city) = org
  )
  SELECT jsonb_build_object(
           'org', (SELECT o.name FROM organizations o WHERE o.id = org),
           'month', m,
           'learners', coalesce(jsonb_agg(jsonb_build_object(
             'name', l.name,
             'active_hours', round((active_seconds(l.id, m, m + interval '1 month') / 3600.0)::numeric, 2)
           ) ORDER BY l.name), '[]'::jsonb))
    INTO result
    FROM learners l;

  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_org_usage_report(date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_org_usage_report(date, uuid) TO authenticated;
