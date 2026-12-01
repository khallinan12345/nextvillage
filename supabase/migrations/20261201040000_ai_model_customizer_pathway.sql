-- AI Model Customizer / Fine-Tuner: was a bare stub (curriculum_status=
-- 'future', no slug, zero rows anywhere) -- one of the remaining
-- zero-curriculum tech pathways. Real weight-level fine-tuning isn't
-- realistic for this audience (no training data, no GPU budget); the
-- lightweight equivalent that actually matters here -- system-prompt +
-- few-shot customization for a specific local audience -- is what gets
-- taught and practiced, matching the pathway's own existing description
-- ("Adapts AI models to local language, crops, or business needs").
-- Ships with a real new interactive tool (ModelCustomizerLabPage.tsx, via
-- the existing chatText()/api/chat path -- no new backend), so this
-- pathway goes to 'live', matching Designer/Community Organizer/Community
-- AI Health Worker's precedent this session for pathways with a genuinely
-- dedicated tool.

UPDATE public.pathways
SET slug = 'ai-model-customizer', curriculum_status = 'live',
    curriculum_note = 'Foundations course on prompt-based customization, plus real practice in the Model Customizer Lab -- customizing an assistant for a local audience and testing whether it actually helped.'
WHERE name = 'AI Model Customizer / Fine-Tuner';

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What Fine-Tuning Really Means (and What You Will Actually Do)',
   'Understand what real model fine-tuning is (updating a model''s weights using training data and real compute cost) and why the lightweight alternative -- prompt-based customization -- is a legitimate, widely-used technique, not a toy stand-in.',
   'Be honest about the gap: real fine-tuning needs labeled training data and GPU budget most learners will never have access to. But a huge share of real "model customization" work in the industry today is actually done through system prompts and a handful of worked examples, not weight training -- this is the real, in-demand skill, not a consolation prize.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'System Prompts as the Customization Lever',
   'Recognize the system prompt as the main lever for changing an AI assistant''s behavior: its persona, its rules, its tone, and the format of its answers.',
   'This platform already teaches "the system prompt is the agent''s brain" in the AI Agentification course -- the same idea applies here, just aimed at adapting an assistant for a specific audience rather than building a new agent from scratch.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Teaching by Example: Few-Shot Customization',
   'Use 2-3 worked examples of an ideal answer inside a system prompt to steer a model''s behavior without any training step at all.',
   'Showing the model what a good answer looks like, directly in the prompt, is often more reliable than describing the rule in the abstract. Walk through one example: instead of saying "answer briefly," show one short, ideal answer and let the model generalize from it.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Evaluating Your Customization',
   'Build a small, fixed set of realistic test questions and judge whether a customized prompt actually performs better than a generic one on them.',
   'This mirrors the evaluation-rubric skill from the AI Ethics & Safety Reviewer pathway: write the test questions before you write the customized prompt, so you are not just eyeballing whichever answer sounds nicer.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Local Language and Context Adaptation',
   'Adapt an assistant''s tone, vocabulary, units, and even its language itself (not just its topic) for a specific local audience.',
   'A generic assistant defaults to a generic, often global-English voice. Real customization for a local audience can mean responding in Pidgin, using local crop names or currency, or assuming context a global-default assistant would not -- this is as much a language and cultural fit problem as a technical one.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes)
JOIN public.pathways p ON p.slug = 'ai-model-customizer'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A model customizer spends the day adapting an AI assistant for a specific audience -- writing and testing system prompts and worked examples, checking whether the customization actually made answers better for that audience, and iterating.',
  ARRAY['Understanding what fine-tuning is and when a lighter approach is the right call', 'Writing system prompts that steer a model''s persona, tone, and rules', 'Using worked examples to teach behavior without training', 'Building a fixed test set and evaluating before vs. after', 'Adapting tone, vocabulary, and language for a specific local audience'],
  'NextVillage teaches the realistic, lightweight version of this skill -- system-prompt and few-shot customization, evaluated against a real test set -- through a dedicated foundations course and the Model Customizer Lab, where learners customize a real assistant for a real local scenario and test whether it helped.',
  'Start with the foundations course',
  '/trades/ai-model-customizer',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'ai-model-customizer'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn what AI can and cannot do', 'Work through the AI Proficiency module.', '/learning/ai'),
  (2::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module.', '/learning/skills'),
  (3::smallint, 'Learn what customization really means', 'Work through the AI Model Customizer foundations course: fine-tuning vs. prompt-based customization, few-shot examples, evaluation, and local-language adaptation.', '/trades/ai-model-customizer'),
  (4::smallint, 'Customize a real assistant for a real audience', 'Pick a local scenario and practice customizing an assistant for it in the Model Customizer Lab -- then test whether your customization actually helped.', '/tech-skills/model-customizer-lab'),
  (5::smallint, 'Practice explaining your customization to someone', 'Practice explaining what you changed and why it helped in Together Learning.', '/playground/together')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'ai-model-customizer'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
