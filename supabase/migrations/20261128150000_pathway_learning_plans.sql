-- A visual, ordered learning plan per pathway: not just one next step, but
-- "first do this, then this, then this" so a learner always knows what's
-- next. AI drafts the steps (status = ai_drafted -> published, same review
-- gate as pathway_deep_dives); progress is self-reported by the learner
-- (Kevin's call: simpler to ship now than auto-detecting completion across
-- every module's own, different completion signal).
--
--   pathway_plan_steps     shared template: ordered steps per pathway
--   learner_plan_progress  per learner: which steps they've marked done.
--                          A row existing IS "done" — no status enum needed.

CREATE TABLE IF NOT EXISTS public.pathway_plan_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pathway_id uuid NOT NULL REFERENCES public.pathways(id) ON DELETE CASCADE,
  step_number smallint NOT NULL CHECK (step_number > 0),
  title text NOT NULL,
  description text,
  next_step_path text,
  status text NOT NULL DEFAULT 'ai_drafted' CHECK (status IN ('ai_drafted', 'reviewed', 'published')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pathway_id, step_number)
);
COMMENT ON TABLE public.pathway_plan_steps IS 'Ordered learning-plan steps per pathway. AI-drafted first, then reviewed and edited by staff; only status = published is ever shown to a learner.';

CREATE TABLE IF NOT EXISTS public.learner_plan_progress (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pathway_id uuid NOT NULL REFERENCES public.pathways(id) ON DELETE CASCADE,
  step_number smallint NOT NULL CHECK (step_number > 0),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, pathway_id, step_number)
);
COMMENT ON TABLE public.learner_plan_progress IS 'Self-reported progress: a row existing means the learner marked that step done. No row = not done yet.';

CREATE OR REPLACE FUNCTION public.pathway_plan_steps_touch() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS pathway_plan_steps_touch ON public.pathway_plan_steps;
CREATE TRIGGER pathway_plan_steps_touch BEFORE UPDATE ON public.pathway_plan_steps FOR EACH ROW EXECUTE FUNCTION public.pathway_plan_steps_touch();
REVOKE ALL ON FUNCTION public.pathway_plan_steps_touch() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.pathway_plan_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_plan_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.pathway_plan_steps FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.learner_plan_progress FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pathway_plan_steps TO authenticated;
GRANT SELECT ON public.learner_plan_progress TO authenticated;
GRANT ALL ON public.pathway_plan_steps TO service_role;
GRANT ALL ON public.learner_plan_progress TO service_role;

-- is_platform_team() already exists (platform_administrator / research_lead / site_administrator).
DROP POLICY IF EXISTS pathway_plan_steps_select ON public.pathway_plan_steps;
CREATE POLICY pathway_plan_steps_select ON public.pathway_plan_steps
  FOR SELECT TO authenticated
  USING (status = 'published' OR public.is_platform_team());

DROP POLICY IF EXISTS own_plan_progress ON public.learner_plan_progress;
CREATE POLICY own_plan_progress ON public.learner_plan_progress
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Mark (or un-mark) one step done for the caller. Upserts by existence.
CREATE OR REPLACE FUNCTION public.mark_plan_step(p_pathway_id uuid, p_step_number smallint, p_done boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF p_done THEN
    INSERT INTO learner_plan_progress (user_id, pathway_id, step_number)
    VALUES (auth.uid(), p_pathway_id, p_step_number)
    ON CONFLICT (user_id, pathway_id, step_number) DO NOTHING;
  ELSE
    DELETE FROM learner_plan_progress
    WHERE user_id = auth.uid() AND pathway_id = p_pathway_id AND step_number = p_step_number;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_plan_step(uuid, smallint, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_plan_step(uuid, smallint, boolean) TO authenticated;

-- AI-drafted plans for the 6 "Live now" paths, grounded in real existing
-- routes (module -> certification -> Together Learning, where that pattern
-- fits; Foundations and Peer Tutor follow their own real curriculum shape).
-- Not published yet — pending Kevin's review, same gate as pathway_deep_dives.
INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  ('Solar / Renewable Energy Technician', 1, 'Learn the foundation', 'Work through the Solar Engineering module: system design and the AI-assisted diagnostic approach.', '/learning/solar-engineering'),
  ('Solar / Renewable Energy Technician', 2, 'Earn your certification', 'Show what you have learned and earn the Solar Engineering certification.', '/certifications/solar-engineering'),
  ('Solar / Renewable Energy Technician', 3, 'Share it with others', 'Practice explaining what you built to a peer in Together Learning.', '/playground/together'),

  ('Financial Literacy Coach', 1, 'Learn the foundation', 'Work through the Financial Literacy module: budgeting, debt, and savings.', '/learning/financial-literacy'),
  ('Financial Literacy Coach', 2, 'Earn your certification', 'Show what you have learned and earn the Financial Literacy certification.', '/certifications/financial-literacy'),
  ('Financial Literacy Coach', 3, 'Practice coaching someone', 'Practice talking someone through a budget in Together Learning.', '/playground/together'),

  ('Small Business Owner', 1, 'Learn the money fundamentals', 'Work through the Financial Literacy module first.', '/learning/financial-literacy'),
  ('Small Business Owner', 2, 'Learn to use AI tools well', 'Work through the AI Ready Skills module for the problem-solving and AI-tool fluency the role runs on.', '/learning/skills'),
  ('Small Business Owner', 3, 'Earn your certification', 'Show what you have learned and earn the Financial Literacy certification.', '/certifications/financial-literacy'),
  ('Small Business Owner', 4, 'Talk it through with others', 'Share your business ideas and get feedback in Together Learning.', '/playground/together'),

  ('AI-Enabled Small Business Advisor', 1, 'Build your AI-tool fluency', 'Work through the AI Ready Skills module first.', '/learning/skills'),
  ('AI-Enabled Small Business Advisor', 2, 'Earn your certification', 'Show what you have learned and earn the AI Ready Skills certification.', '/certifications/ai-ready-skills'),
  ('AI-Enabled Small Business Advisor', 3, 'Add the business grounding', 'Work through the Financial Literacy module so your advice is grounded in real numbers.', '/learning/financial-literacy'),
  ('AI-Enabled Small Business Advisor', 4, 'Practice advising someone', 'Practice explaining an AI tool to a non-technical business owner in Together Learning.', '/playground/together'),

  ('Teacher (Math / English / Science)', 1, 'Build your Math foundation', 'Work through the Math Skills module.', '/math-skills'),
  ('Teacher (Math / English / Science)', 2, 'Build your English foundation', 'Work through the English Skills module.', '/english-skills'),
  ('Teacher (Math / English / Science)', 3, 'Build your Science foundation', 'Work through the Science Skills module.', '/science-skills'),
  ('Teacher (Math / English / Science)', 4, 'Practice explaining to someone', 'Practice teaching what you have learned to a peer in Together Learning.', '/playground/together'),

  ('Peer Tutor / Mentor', 1, 'Practice with an AI partner first', 'Rehearse explanations in AI Learning before teaching a real peer.', '/learning/ai'),
  ('Peer Tutor / Mentor', 2, 'Teach a real peer', 'Put it into practice with a real peer in Together Learning.', '/playground/together')
) AS v(name, step_number, title, description, next_step_path)
JOIN public.pathways p ON p.name = v.name
ON CONFLICT (pathway_id, step_number) DO NOTHING;
