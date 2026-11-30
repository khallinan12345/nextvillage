-- AI Agent Engineer — unlike the three trade-curriculum pathways before it,
-- this one needs NO new content at all. NextVillage already has a mature,
-- complete module for this: AI Workflow Development
-- (/tech-skills/ai-workflow-development) has learners plan, build, secure,
-- and deploy a real full-stack app with a working AI agent as its core
-- feature, with a full certification
-- (/certifications/ai-workflow-dev) to prove it. This is a stronger match
-- than "foundation_exists" — it's wired the same way the 23 already-`live`
-- pathways are (real module + real certification + playground/together),
-- confirmed by reading those pathways' own deep-dive/plan-step rows first.
--
-- Picked next among "future" pathways tied at the highest outlook score
-- (5/5) for having no physical or clinical liability to weigh, like
-- Electrician, Nurse/Clinical Worker, and Community Health Worker do.

UPDATE public.pathways
SET curriculum_status = 'live'
WHERE name = 'AI Agent Engineer ("Agentification" Specialist)';

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An AI agent engineer spends the day building a real, working application end to end - planning what the agent should actually do and for whom, wiring up a live database, building and testing the agent itself, locking down who can see what data, and shipping something a real person can use.',
  ARRAY['Planning what an AI agent should do and for whom', 'Connecting a real app to a live database', 'Building and testing the agent itself', 'Securing data with Row Level Security before sharing it', 'Deploying and sharing a working app'],
  'NextVillage already teaches this in full through the AI Workflow Development course - NextVillage''s name for exactly this skill, sometimes called "AI Agent Engineering" or "Agentification" in the job market. It is a complete project where learners build a real app with a working AI agent, then prove it through the AI Workflow Development certification.',
  'Start building your AI agent',
  '/tech-skills/ai-workflow-development',
  'ai_drafted'
FROM public.pathways p
WHERE p.name = 'AI Agent Engineer ("Agentification" Specialist)'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Build the app and the agent', 'Work through AI Workflow Development: plan, build, and deploy a real full-stack app with a working AI agent at its core.', '/tech-skills/ai-workflow-development'),
  (2::smallint, 'Certify what you built', 'Prove what you learned through the AI Workflow Development certification.', '/certifications/ai-workflow-dev'),
  (3::smallint, 'Share it with others', 'Bring what you built into Together and talk through it with other learners.', '/playground/together')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.name = 'AI Agent Engineer ("Agentification" Specialist)'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
