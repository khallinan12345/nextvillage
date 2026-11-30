-- Caregiver (Elder / Disability Support) — foundations only, same pattern
-- as Social Worker / Case Worker and Early Childhood Educator. This
-- pathway's recipients are among the most vulnerable people in a
-- community, so no casebook-style tool is built for it: that would mean
-- storing real records about an elder or disabled person's health,
-- routines, and home situation without the safeguarding infrastructure
-- that data actually needs. "AI monitoring and reminder tools" from the
-- pathway's own description is taught as a support that never replaces a
-- caregiver's own attention, not built as a monitoring product.

UPDATE public.pathways
SET slug = 'caregiver-elder-disability-support', curriculum_status = 'foundation_exists'
WHERE name = 'Caregiver (Elder / Disability Support)';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Caregiver (Elder / Disability Support)', 'Learn to support someone with dignity and real choice, use AI monitoring tools as a support rather than a replacement for attention, recognize real emergencies, and protect against burnout.', 'Trade Skills', 'caregiver-elder-disability-support', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'caregiver-elder-disability-support'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What Caregiving With Dignity Actually Means',
   'Explain why respecting a person''s own choices and independence, not just completing tasks for them, is the core of dignified care.',
   'It is faster to simply do a task for someone than to let them do part of it themselves, but doing everything for someone who is able to do part of it themselves quietly takes away their independence over time. Asking what someone wants and can still do, rather than assuming, and supporting rather than replacing their own effort, is what separates dignified care from efficient task-completion.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Using AI Monitoring and Reminder Tools Without Replacing Attention',
   'Use an AI monitoring or reminder tool as a support for a caregiver''s own attention, never as a substitute for actually checking in on someone.',
   'A reminder tool is genuinely useful for things like medication timing or routine tasks, but it cannot replace actually looking at and talking with the person being cared for - tone of voice, mood, and subtle physical changes are things a tool will not catch. Treating a monitoring tool as one more input, not the thing doing the caring, keeps the real attention where it belongs.',
   'Never rely on an AI monitoring or reminder tool as a substitute for checking on a person directly - a tool can miss a real change in someone''s condition that only a human presence would notice.',
   'ai_drafted'),
  (3::smallint,
   'Recognizing a Real Emergency vs. a Routine Concern',
   'Distinguish signs that need an immediate emergency response from ordinary day-to-day concerns that can be handled at a normal pace.',
   'Sudden confusion, difficulty breathing, a fall with injury, or chest pain need an immediate response, not a wait-and-see approach - recognizing these danger signs quickly, and acting on them without delay, matters more than almost anything else in this role. Most day-to-day concerns (a missed meal, a bad mood, a minor ache) are real but do not need that same urgency, and treating every concern as an emergency wears out both the caregiver and the person being cared for.',
   'Never delay seeking emergency help for signs like sudden confusion, difficulty breathing, a fall with injury, or chest pain - act immediately rather than waiting to see if it passes.',
   'ai_drafted'),
  (4::smallint,
   'Respecting Privacy and Consent in Caregiving',
   'Respect a person''s privacy and get their consent for care decisions whenever they are able to give it, rather than deciding on their behalf by default.',
   'Even someone who needs significant support usually retains some ability to decide things about their own body and daily life, and defaulting to deciding for them, rather than asking, erodes their dignity over time. Privacy matters here too - what is shared about someone''s condition, and with whom, should follow what that person (or their legitimate decision-maker, if they truly cannot decide) actually wants.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Caregiver Well-Being: Recognizing and Preventing Burnout',
   'Recognize the early signs of caregiver burnout and apply simple, concrete steps to prevent it before it affects the quality of care.',
   'Caregiving is demanding, and a caregiver who is exhausted, resentful, or emotionally depleted cannot provide the dignified, attentive care this role calls for - noticing early burnout signs (growing irritability, dread, physical exhaustion) in oneself is not a weakness, it is part of doing the job well. Real breaks, sharing the load where possible, and asking for help before reaching a breaking point protect both the caregiver and the person receiving care.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'caregiver-elder-disability-support'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A caregiver spends the day supporting someone''s own choices and independence, using AI reminder tools as a support without losing real attention, watching closely for the signs that mean an immediate emergency, and respecting that person''s privacy and consent throughout.',
  ARRAY['Supporting independence and choice, not just completing tasks', 'Using AI monitoring and reminder tools as a support, not a substitute, for attention', 'Recognizing real emergencies and acting immediately', 'Respecting privacy and consent in care decisions', 'Recognizing and preventing caregiver burnout'],
  'NextVillage teaches this through a dedicated foundations course. There is deliberately no casebook practice tool for this pathway - storing real records about an elder or disabled person''s care needs real safeguarding infrastructure this platform does not build as a training exercise.',
  'Start with the foundations course',
  '/trades/caregiver-elder-disability-support',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'caregiver-elder-disability-support'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Caregiver foundations course: dignified care, using AI monitoring tools responsibly, recognizing emergencies, privacy and consent, and preventing burnout.', '/trades/caregiver-elder-disability-support')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'caregiver-elder-disability-support'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
