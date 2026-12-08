-- Safety alerts from the AI coaching chats, with a "reviewed" mark.
--
-- When a learner's message to a coach trips the safety classifier (api/_lib/safetyGuardrails.js:
-- self-harm, harm to others, hate), the leaders get an email and a row goes into system_events.
-- Nothing records that a leader looked at it, and leaders cannot read system_events. This table
-- keeps one row per alert, readable by the learner's leaders, with a reviewed mark.
--
--   * Rows are written by the server (service role) at the moment the alert is raised.
--   * Leaders of the learner's organization (and platform administrators) can read them, and
--     mark them reviewed with review_chat_safety_flags(). Nobody can edit or delete rows directly.
--   * disposition: 'followed_up' (the leader checked in or took action) or 'false_alarm'.
--     Unlike the Together flags, "reviewed" is never a way to make an alert disappear unseen:
--     the review, the reviewer and an optional note stay on the row.
--   * Kept two years, like the other safeguarding records (purge_operational_logs below).

CREATE TABLE IF NOT EXISTS public.chat_safety_flags (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at       timestamptz NOT NULL DEFAULT now(),
  organization_id  uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  user_id          uuid NOT NULL,
  learner_name     text,
  page             text,
  category         text NOT NULL CHECK (category IN ('self_harm', 'harm_to_others', 'hate_or_discriminatory')),
  excerpt          text NOT NULL,
  status           text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed')),
  disposition      text CHECK (disposition IN ('followed_up', 'false_alarm')),
  review_note      text,
  reviewed_by      uuid,
  reviewed_at      timestamptz,
  CONSTRAINT chat_safety_flags_review_complete CHECK (
    (status = 'open' AND disposition IS NULL AND reviewed_at IS NULL)
    OR (status = 'reviewed' AND disposition IS NOT NULL AND reviewed_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS chat_safety_flags_open_idx
  ON public.chat_safety_flags (organization_id, created_at DESC) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS chat_safety_flags_user_idx
  ON public.chat_safety_flags (user_id, created_at DESC);

ALTER TABLE public.chat_safety_flags ENABLE ROW LEVEL SECURITY;

-- New tables get privileges for anon and authenticated automatically; take them back per role,
-- then give leaders read access only (writes go through the server or the review function).
REVOKE ALL ON public.chat_safety_flags FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.chat_safety_flags TO authenticated;
GRANT ALL ON public.chat_safety_flags TO service_role;

DROP POLICY IF EXISTS chat_safety_flags_select ON public.chat_safety_flags;
CREATE POLICY chat_safety_flags_select ON public.chat_safety_flags
  FOR SELECT TO authenticated
  USING (public.leads_organization(organization_id));

-- ── Mark one learner's alerts reviewed ─────────────────────────────────
-- Takes a list so a learner who tripped the check several times in one conversation is
-- reviewed once. Every alert in the list must belong to an organization the caller leads.
CREATE OR REPLACE FUNCTION public.review_chat_safety_flags(
  p_flag_ids    uuid[],
  p_disposition text,
  p_note        text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer;
BEGIN
  IF p_disposition NOT IN ('followed_up', 'false_alarm') THEN
    RAISE EXCEPTION 'p_disposition must be followed_up or false_alarm';
  END IF;
  IF p_flag_ids IS NULL OR cardinality(p_flag_ids) = 0 THEN
    RETURN 0;
  END IF;
  IF cardinality(p_flag_ids) > 100 THEN
    RAISE EXCEPTION 'Too many alerts in one review';
  END IF;

  IF EXISTS (
    SELECT 1 FROM chat_safety_flags f
     WHERE f.id = ANY (p_flag_ids) AND NOT leads_organization(f.organization_id)
  ) THEN
    RAISE EXCEPTION 'Only a leader of this organization can review its safety alerts';
  END IF;

  UPDATE chat_safety_flags
     SET status = 'reviewed',
         disposition = p_disposition,
         review_note = nullif(left(btrim(coalesce(p_note, '')), 500), ''),
         reviewed_by = auth.uid(),
         reviewed_at = now()
   WHERE id = ANY (p_flag_ids) AND status = 'open';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.review_chat_safety_flags(uuid[], text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_chat_safety_flags(uuid[], text, text) TO authenticated;

COMMENT ON TABLE public.chat_safety_flags IS
  'One row per safety alert raised in an AI coaching chat. Written by the server; leaders read it and mark it reviewed with review_chat_safety_flags(). Kept two years.';

-- ── Retention: two years, with the other safeguarding records ──────────
CREATE OR REPLACE FUNCTION public.purge_operational_logs()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  n_events bigint;
  n_safety bigint;
  n_cost   bigint;
  n_code   bigint;
  n_together bigint;
  n_chat_flags bigint;
BEGIN
  DELETE FROM system_events
   WHERE created_at < now() - interval '180 days'
     AND event_type NOT LIKE 'safety\_flag\_%';
  GET DIAGNOSTICS n_events = ROW_COUNT;

  DELETE FROM system_events
   WHERE created_at < now() - interval '2 years'
     AND event_type LIKE 'safety\_flag\_%';
  GET DIAGNOSTICS n_safety = ROW_COUNT;

  DELETE FROM together_safety_flags
   WHERE created_at < now() - interval '2 years';
  GET DIAGNOSTICS n_together = ROW_COUNT;

  DELETE FROM chat_safety_flags
   WHERE created_at < now() - interval '2 years';
  GET DIAGNOSTICS n_chat_flags = ROW_COUNT;

  UPDATE api_cost_log
     SET user_id = NULL, city = NULL
   WHERE logged_at < now() - interval '13 months'
     AND (user_id IS NOT NULL OR city IS NOT NULL);
  GET DIAGNOSTICS n_cost = ROW_COUNT;

  DELETE FROM code_execution_log WHERE created_at < now() - interval '30 days';
  GET DIAGNOSTICS n_code = ROW_COUNT;

  RETURN jsonb_build_object(
    'system_events_deleted', n_events,
    'safety_events_deleted', n_safety,
    'together_safety_flags_deleted', n_together,
    'chat_safety_flags_deleted', n_chat_flags,
    'api_cost_rows_detached', n_cost,
    'code_runs_deleted', n_code
  );
END;
$function$;
