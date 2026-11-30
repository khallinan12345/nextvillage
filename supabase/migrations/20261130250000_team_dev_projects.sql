-- team_dev_projects — pairing/coordination table for the new "Team Software
-- Development" skill (GitHubTeamPanel.tsx, TeamSoftwareDevelopmentPage.tsx,
-- not yet built — this is PR 1 of 2, schema only, inert until the feature
-- PR lands). Two learners pair on a real shared GitHub repo: one opens a
-- branch + pull request, the other reviews and merges it on github.com.
--
-- No existing pairing primitive fit this: /playground/together
-- (together_rooms/together_messages) is N-person, org-wide group chat, not
-- a 2-person paired room. This mirrors the org join-code pattern instead
-- (generate_join_code() / add_org_join_code() in the baseline schema) —
-- the same reason that pattern needs a SECURITY DEFINER RPC applies here:
-- plain RLS can't let a stranger become partner_user_id, since at the
-- moment they try to join they are neither owner_user_id nor
-- partner_user_id yet.

CREATE TABLE public.team_dev_projects (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_user_id           uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  join_code                 text NOT NULL UNIQUE,
  owner_github_username     text,
  partner_github_username   text,
  repo_name                 text,
  repo_full_name            text,
  default_branch            text NOT NULL DEFAULT 'main',
  status                    text NOT NULL DEFAULT 'awaiting_partner'
    CHECK (status IN ('awaiting_partner','partner_joined','repo_created',
                       'partner_invited','partner_collaborator',
                       'branch_pushed','pr_open','pr_approved','merged')),
  current_round             smallint NOT NULL DEFAULT 1,
  current_author_user_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  current_branch_name       text,
  current_pr_number         integer,
  current_pr_url            text,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_team_dev_projects_updated_at BEFORE UPDATE ON public.team_dev_projects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.team_dev_projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY team_dev_projects_select ON public.team_dev_projects
  FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid() OR partner_user_id = auth.uid() OR public.is_platform_team());

CREATE POLICY team_dev_projects_insert ON public.team_dev_projects
  FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = auth.uid() AND partner_user_id IS NULL);

CREATE POLICY team_dev_projects_update ON public.team_dev_projects
  FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid() OR partner_user_id = auth.uid() OR public.is_platform_team())
  WITH CHECK (owner_user_id = auth.uid() OR partner_user_id = auth.uid() OR public.is_platform_team());

-- Same idiomatic shape as generate_join_code(), scoped to this table's own
-- join_code column rather than organizations.join_codes.
CREATE OR REPLACE FUNCTION public.generate_team_dev_join_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  taken boolean;
BEGIN
  LOOP
    code := '';
    FOR i IN 1..6 LOOP
      code := code || substr(chars, floor(random() * length(chars) + 1)::int, 1);
    END LOOP;
    SELECT EXISTS(SELECT 1 FROM public.team_dev_projects WHERE join_code = code) INTO taken;
    EXIT WHEN NOT taken;
  END LOOP;
  RETURN code;
END;
$$;

-- The only way a non-owner can become partner_user_id — mirrors
-- add_org_join_code()'s "privileged write via RPC, then normal RLS after."
-- Every write after this one is a normal RLS-checked UPDATE.
CREATE OR REPLACE FUNCTION public.join_team_dev_project(p_join_code text)
RETURNS public.team_dev_projects
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row_rec public.team_dev_projects;
BEGIN
  SELECT * INTO row_rec FROM public.team_dev_projects
    WHERE upper(join_code) = upper(p_join_code) AND partner_user_id IS NULL
    FOR UPDATE;

  IF row_rec.id IS NULL THEN
    RAISE EXCEPTION 'Invalid or already-used join code';
  END IF;

  IF row_rec.owner_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot join your own project';
  END IF;

  UPDATE public.team_dev_projects
    SET partner_user_id = auth.uid(), status = 'partner_joined', updated_at = now()
    WHERE id = row_rec.id
    RETURNING * INTO row_rec;

  RETURN row_rec;
END;
$$;

REVOKE ALL ON FUNCTION public.join_team_dev_project(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.join_team_dev_project(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.join_team_dev_project(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_team_dev_join_code() TO authenticated;

REVOKE ALL ON public.team_dev_projects FROM PUBLIC;
REVOKE ALL ON public.team_dev_projects FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.team_dev_projects TO authenticated;
GRANT ALL ON public.team_dev_projects TO service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.team_dev_projects;
