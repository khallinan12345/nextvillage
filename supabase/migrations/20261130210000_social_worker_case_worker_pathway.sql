-- Social Worker / Case Worker — foundations only, deliberately. Unlike the
-- casebook pathways (Agriculture, Fishing, Animal Husbandry, Computer
-- Repair), this one is NOT given a new casebook-style practice tool: that
-- would mean collecting and storing real records about vulnerable
-- community members (safeguarding, abuse, family crisis) without the
-- heavier consent/RLS/safety-officer infrastructure that kind of data
-- actually needs — a real decision, not an oversight. Foundations content
-- focuses on confidentiality, trust, and knowing one's limits; "AI case-
-- notes support, always human-reviewed" is taught as a principle rather
-- than built as a tool that would itself need to hold sensitive records.

UPDATE public.pathways
SET slug = 'social-worker-case-worker', curriculum_status = 'foundation_exists'
WHERE name = 'Social Worker / Case Worker';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Social Worker / Case Worker', 'Learn to build trust with someone in a vulnerable situation, protect confidentiality, and know when a case is beyond what you can handle alone.', 'Trade Skills', 'social-worker-case-worker', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'social-worker-case-worker'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What a Case Worker Actually Does: Connecting, Not Fixing',
   'Explain why a case worker''s core job is connecting someone to the right support, not solving their problem directly.',
   'A case worker rarely has the power to fix someone''s underlying situation alone - what they can reliably do is understand what someone actually needs and connect them to the specific person, program, or service that can help with that need. Treating "connecting well" as the real job, rather than "fixing everything," keeps expectations honest for both the worker and the person they are helping.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Building Trust With Someone in a Vulnerable Situation',
   'Use calm, non-judgmental listening to build enough trust that someone in a vulnerable situation will actually share what is really going on.',
   'Someone in a difficult situation is often deciding, in the first few minutes, whether this particular person is safe to be honest with. Reacting with visible shock, judgment, or rushing to advice before really listening are the fastest ways to lose that trust. Calm, patient listening - letting someone tell their own story in their own order - is what actually opens the door to helping them.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Confidentiality and Why It Is Non-Negotiable',
   'Explain why strict confidentiality is essential to a case worker''s role, and identify the narrow situations where it must still be broken.',
   'A case worker who cannot be trusted to keep information private will simply stop being told the truth - confidentiality is not a nice-to-have, it is the precondition for the job being possible at all. The one real exception is when someone is in immediate danger (to themselves or someone else) - in that specific situation, safety overrides privacy, and that boundary needs to be clear to both the worker and the person they are helping from the very first conversation.',
   'Confidentiality is broken only when someone is in immediate danger to themselves or another person - never for convenience, curiosity, or because a situation feels dramatic. When that line is crossed, it must go to a supervisor or the appropriate authority immediately, not be handled alone.',
   'ai_drafted'),
  (4::smallint,
   'Using AI for Case Notes, Always Human-Reviewed',
   'Use an AI tool to help draft or organize case notes while treating every AI-generated summary as a draft that a human must check, never a final record.',
   'An AI tool can speed up turning a conversation into organized notes, but it can also misread tone, drop an important detail, or phrase something in a way that misrepresents what was actually said - especially with sensitive, emotionally complex conversations. Every AI-assisted note needs a human read-through against what was actually said before it becomes part of a real record.',
   'Never let an AI-generated case note stand as the final record without a human reviewing it against what was actually said - a misread detail in a vulnerable person''s case file can cause real harm.',
   'ai_drafted'),
  (5::smallint,
   'Knowing Your Limits and When to Escalate',
   'Recognize the situations that are beyond a case worker''s training and require escalating to a supervisor or specialist, rather than handling it alone.',
   'A case involving active abuse, a medical or mental health emergency, or legal matters is beyond what a case worker should handle solo - recognizing this quickly and escalating is a sign of good judgment, not failure. Staying within a clearly understood scope of what one is actually trained and authorized to do protects both the case worker and the person they are trying to help.',
   'Never attempt to handle a case of active abuse, a medical/mental health emergency, or a legal matter alone - escalate to a supervisor or the appropriate specialist immediately.',
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'social-worker-case-worker'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A social worker or case worker spends the day listening carefully to understand what someone in a difficult situation actually needs, protecting their privacy, using AI case-note tools only as a human-reviewed draft, and knowing exactly when a case is beyond what they should handle alone.',
  ARRAY['Connecting people to the right support rather than trying to fix everything', 'Building trust through calm, non-judgmental listening', 'Protecting confidentiality, and knowing the one exception', 'Using AI case-note tools as a draft a human always reviews', 'Recognizing when to escalate beyond one''s own training'],
  'NextVillage teaches this through a dedicated foundations course. There is deliberately no casebook practice tool for this pathway - storing real records about vulnerable community members needs real safeguarding infrastructure this platform does not build as a training exercise.',
  'Start with the foundations course',
  '/trades/social-worker-case-worker',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'social-worker-case-worker'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Social Worker / Case Worker foundations course: connecting rather than fixing, building trust, confidentiality, AI-assisted case notes, and knowing when to escalate.', '/trades/social-worker-case-worker')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'social-worker-case-worker'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
