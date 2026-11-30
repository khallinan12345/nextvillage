-- Wires the new Team Software Development page (GitHubTeamPanel.tsx,
-- TeamSoftwareDevelopmentPage.tsx) into the existing, already-published
-- "AI-Assisted Software / App Developer" pathway. Added as step 7, after
-- the existing 6 published steps — those are left untouched, matching how
-- the IoT pathway's Raspberry Pi topic was added without disturbing its
-- already-published rows. The deep-dive's core_skills gets the matching
-- addition and goes back to ai_drafted alongside it, for the same reason.

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, 7::smallint, 'Practice real team collaboration',
  'Pair up with another learner and practice a real team git workflow: one of you opens a branch and a pull request, the other reviews and merges it — the same way real software teams work.',
  '/tech-skills/team-software-development', 'ai_drafted'
FROM public.pathways p
WHERE p.name = 'AI-Assisted Software / App Developer'
ON CONFLICT (pathway_id, step_number) DO NOTHING;

UPDATE public.pathway_deep_dives d
SET
  core_skills = array_append(d.core_skills, 'Collaborating with a teammate using real Git branches, pull requests, and code review'),
  status = 'ai_drafted'
FROM public.pathways p
WHERE d.pathway_id = p.id AND p.name = 'AI-Assisted Software / App Developer';
