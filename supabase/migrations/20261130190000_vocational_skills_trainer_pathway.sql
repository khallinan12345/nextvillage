-- Vocational Skills Trainer — foundations only, by design, same pattern as
-- Nutrition & Public Health Educator and IoT Technician originally. This
-- pathway is naturally motivated by everything already built this
-- session: a trainer's real "practice" is mentoring and assessing a peer
-- going through one of NextVillage's own trade foundations courses
-- (Computer Repair, Climate-Smart Farming, Electronics Repair, Designer,
-- etc.) — no new tool needed, just good framing. The foundations course
-- teaches teaching: breaking a skill into steps, giving useful feedback,
-- assessing fairly, and using AI-assisted assessment as a support tool
-- rather than a replacement for a trainer's own judgment.

UPDATE public.pathways
SET slug = 'vocational-skills-trainer', curriculum_status = 'foundation_exists'
WHERE name = 'Vocational Skills Trainer';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Vocational Skills Trainer', 'Learn to break a hands-on skill into teachable steps, give feedback that actually helps, and assess competency fairly, using AI assessment tools as a support, not a replacement.', 'Trade Skills', 'vocational-skills-trainer', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'vocational-skills-trainer'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What Makes Someone Actually Learn a Hands-On Skill',
   'Explain why demonstration plus guided practice plus feedback teaches a hands-on skill far better than explanation alone.',
   'Telling someone how to do something and watching them actually try it, with correction along the way, are completely different experiences - most real skill-building happens in the guided-practice-and-feedback loop, not in the explanation that comes before it. A trainer who only explains, and never watches someone actually attempt the skill, has not really taught it yet.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Breaking a Skill Into Teachable Steps',
   'Break a hands-on skill down into a sequence of smaller steps a learner can practice and succeed at one at a time.',
   'A skill that looks like one smooth action to an expert is almost always several smaller steps chained together - naming and separating those steps is what makes a skill teachable instead of just demonstrable. Teaching all the steps at once overwhelms a beginner; teaching them in a sequence, each one practiced until it is solid, builds real competence faster.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Giving Feedback That Actually Helps',
   'Give specific, actionable feedback tied to one clear next step, instead of vague praise or vague criticism.',
   '"Good job" and "that''s not quite right" both tell a learner almost nothing useful. Feedback that names exactly what happened ("the second wire connection came loose because the strip was too long") and exactly what to try differently next time is what actually improves the next attempt. Feedback given right after the attempt, while it is still fresh, works better than feedback saved for later.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Assessing Competency Fairly',
   'Apply a consistent set of criteria to judge whether a learner has actually mastered a skill, rather than relying on a general impression.',
   'A trainer''s general impression of a learner is vulnerable to bias - deciding in advance exactly what "competent" looks like for a specific skill, and checking every learner against the same criteria, is what makes an assessment fair and trustworthy. A simple rubric - the same short list of concrete things to check, used for everyone - is a trainer''s best tool for this.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Using AI-Assisted Skill Assessment Responsibly',
   'Use an AI-assisted assessment tool as a support for a trainer''s own judgment, not as a replacement for it.',
   'An AI assessment tool can be fast and consistent at checking defined criteria, but it cannot see everything a human trainer notices in person - hesitation, a near-miss that got lucky, a learner who is nervous but actually competent. Treating an AI assessment as one useful input, not the final word, keeps the real judgment where it belongs: with the trainer who has actually watched the learner work.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'vocational-skills-trainer'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A vocational skills trainer spends the day breaking a hands-on skill into teachable steps, watching a learner attempt it, giving specific feedback they can actually use, and fairly judging when they have really mastered it.',
  ARRAY['Teaching through demonstration, guided practice, and feedback', 'Breaking a skill into teachable steps', 'Giving specific, actionable feedback', 'Assessing competency fairly and consistently', 'Using AI-assisted assessment as a support, not a replacement, for judgment'],
  'NextVillage teaches this through a dedicated foundations course. Real practice comes from mentoring and assessing a peer going through one of NextVillage''s own trade foundations courses - no separate tool is needed for that.',
  'Start with the foundations course',
  '/trades/vocational-skills-trainer',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'vocational-skills-trainer'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Vocational Skills Trainer foundations course: how skills are actually learned, breaking a skill into steps, giving useful feedback, fair assessment, and using AI assessment responsibly.', '/trades/vocational-skills-trainer')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'vocational-skills-trainer'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
