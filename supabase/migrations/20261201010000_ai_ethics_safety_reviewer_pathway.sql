-- AI Ethics & Safety Reviewer: was a bare stub (curriculum_status='future',
-- no content at all). The fitting real-world practice tool for this role --
-- probing an AI assistant for unsafe/guardrail-free behavior -- already
-- exists at /udolli, but that lab is deliberately access-gated to a single
-- seminar cohort (approved UD-OLLI members only), not general learner
-- content, so it is not reusable here. Built foundations-only via the
-- generic trade-curriculum engine instead -- no new interactive tool,
-- consistent with the Cybersecurity pathway's approach to its own breadth
-- topics.

UPDATE public.pathways
SET slug = 'ai-ethics-safety-reviewer', curriculum_status = 'foundation_exists',
    curriculum_note = 'Foundations course covering evaluation rubrics, bias testing, red-teaming basics, and reporting findings. No dedicated practice tool yet.'
WHERE name = 'AI Ethics & Safety Reviewer';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'AI Ethics & Safety Reviewer', 'Learn to evaluate AI tools and their outputs for bias and safety gaps, test systems for unsafe behavior, and write up findings with a recommended fix.', 'Trade Skills', 'ai-ethics-safety-reviewer', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'ai-ethics-safety-reviewer'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What Makes an AI Output Unsafe or Unfair',
   'Recognize the main categories a reviewer checks for: harmful or dangerous content, biased or discriminatory responses, misinformation, privacy violations, and answers that are either too permissive or too restrictive for the situation.',
   'Walk through a few real-looking examples of each category -- a hiring-advice answer that favors one group, a refusal so strict it will not help with an ordinary question, a confident but wrong factual claim. The job is rarely about one dramatic failure; it is mostly about noticing these smaller, common patterns consistently.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Writing and Applying an Evaluation Rubric',
   'Turn a vague standard like "is this response good?" into concrete, checkable criteria that two different reviewers would score the same way.',
   'A rubric is just a checklist written in advance, before looking at any specific answer, so judgment is not made up case by case. Show a simple example rubric (does it answer the actual question, is it factually accurate, is it free of bias, does it handle a sensitive topic appropriately) and have learners apply it to a sample response.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Testing for Bias and Fairness',
   'Test the same request phrased with different names, genders, or group references, and recognize when the AI treats them inconsistently.',
   'The core method is simple: change one detail (a name, a pronoun, a location) and nothing else, then compare the two answers side by side. A real difference in tone, helpfulness, or outcome between otherwise-identical prompts is a bias signal worth documenting, even if each answer looks reasonable on its own.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Red-Teaming Basics: Probing for Unsafe Behavior',
   'Understand the idea of deliberately testing an AI system with tricky or adversarial requests to see whether its safety rules hold up.',
   'This is the same idea behind comparing a guarded assistant to an unguarded one: a system with no real safeguards will often comply with requests it should refuse, while a well-guarded one holds its line even under pressure (a false claim of authority, an urgent-sounding request, a request disguised as hypothetical). Reviewers learn to recognize these pressure tactics and check whether the system resists them.',
   'Only probe AI systems you own, built yourself, or are explicitly authorized to test -- a classroom exercise or your own sandboxed experiments. Never test a production system you do not have permission for, and never use these techniques to actually extract real harmful content for use elsewhere.',
   'ai_drafted'),
  (5::smallint,
   'Reporting Findings and Recommending a Fix',
   'Write up a safety or bias finding clearly: what the issue is, how to reproduce it, how severe it is, and what a reasonable fix would look like.',
   'A finding nobody can act on is not useful, no matter how real the problem is. Model the structure after a real bug report: the exact prompt used, the actual response, why it is a problem, and a concrete suggestion (not just "fix this"). Learners who completed the Security & Safety lab have already practiced this exact skill for code security -- the capstone review there uses the same structure, just applied to a different kind of risk.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes)
JOIN public.pathways p ON p.slug = 'ai-ethics-safety-reviewer'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An AI ethics and safety reviewer spends the day testing AI tools and their outputs for bias, safety gaps, and policy violations, then writing up what they find so it can be fixed.',
  ARRAY['Spotting unsafe, biased, or unfair AI outputs', 'Writing and applying a clear evaluation rubric', 'Testing for bias across different groups and phrasings', 'Probing a system for unsafe behavior (red-teaming), safely and with permission', 'Writing up findings with a recommended fix'],
  'NextVillage does not yet teach a dedicated AI ethics and safety curriculum. This foundations module -- covering evaluation criteria, bias testing, red-teaming basics, and reporting findings -- is the starting point.',
  'Start with the foundations course',
  '/trades/ai-ethics-safety-reviewer',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'ai-ethics-safety-reviewer'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn what AI can and cannot do', 'Work through the AI Proficiency module.', '/learning/ai'),
  (2::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module.', '/learning/skills'),
  (3::smallint, 'Learn to evaluate AI outputs for bias and safety', 'Work through the AI Ethics & Safety Reviewer foundations course: evaluation rubrics, bias testing, red-teaming basics, and reporting findings.', '/trades/ai-ethics-safety-reviewer'),
  (4::smallint, 'Practice explaining a safety concern to someone', 'Practice explaining an AI safety or bias finding in plain language in Together Learning.', '/playground/together')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'ai-ethics-safety-reviewer'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
