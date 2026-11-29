-- AI-drafted deep-dive and learning-plan content for Community AI Trainer /
-- Educator. Added after a real test session converged on this pathway and
-- found nothing waiting for it: no deep dive, no plan steps, so the page
-- fell back to showing a leftover plan from an earlier, different pathway
-- still sitting on the learner's shortlist. Grounded in real routes so a
-- learner aiming for broad AI-tech readiness (not just one module) gets a
-- plan that actually spans AI Proficiency, AI Ready Skills, Security &
-- Safety, and AI Workflow practice. Pending Kevin's review before publish,
-- same ai_drafted -> published gate as the rest of this content.

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn what AI can and cannot do', 'Work through the AI Proficiency module: what AI is good at, where it makes mistakes, and how to check its answers.', '/learning/ai'),
  (2::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module: practice using AI tools well across many kinds of tasks, not just one approach.', '/learning/skills'),
  (3::smallint, 'Learn to keep AI use safe', 'Work through the Security & Safety module, so you can help your neighbors protect their information and use AI responsibly.', '/tech-skills/security-safety'),
  (4::smallint, 'Practice applying AI to real problems', 'Work through AI Workflow / Prompt Design practice, using real examples from your own village, like farming, small business, or local services.', '/tech-skills/ai-workflow-development'),
  (5::smallint, 'Earn your certification', 'Show what you have learned and earn the AI Ready Skills certification.', '/certifications/ai-ready-skills'),
  (6::smallint, 'Practice teaching someone', 'Practice explaining an AI tool to a neighbor or peer in Together Learning.', '/playground/together')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.name = 'Community AI Trainer / Educator'
ON CONFLICT (pathway_id, step_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A Community AI Trainer spends the day showing neighbors - shopkeepers, farmers, students - how to use AI tools safely and well: answering their questions, running small demonstrations, and helping them avoid common mistakes.',
  ARRAY['Explaining AI tools in plain language', 'Spotting where AI gets things wrong', 'Teaching safe, responsible AI use', 'Hands-on practice with real local examples'],
  'NextVillage teaches the foundation for this through AI Proficiency, AI Ready Skills, and Security & Safety - then you practice teaching what you have learned in Together Learning.',
  'Start with AI Proficiency',
  '/learning/ai',
  'ai_drafted'
FROM public.pathways p
WHERE p.name = 'Community AI Trainer / Educator'
ON CONFLICT (pathway_id) DO NOTHING;
