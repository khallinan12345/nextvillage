-- Early Childhood Educator — foundations only, same pattern as Nutrition &
-- Public Health Educator and Vocational Skills Trainer. No existing
-- casebook tool fits, and none should be built here casually: this
-- pathway's audience is young children themselves, so the AI-generated
-- activity content described in the pathway's own ai_integration text
-- ("carefully limited activity-content generation") is taught with real
-- limits - always reviewed by the educator before use, never shown to a
-- child unverified - rather than built as an unreviewed content pipeline.

UPDATE public.pathways
SET slug = 'early-childhood-educator', curriculum_status = 'foundation_exists'
WHERE name = 'Early Childhood Educator';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Early Childhood Educator', 'Learn how young children actually learn, design age-appropriate activities, use AI-generated content with real limits, and partner with parents.', 'Trade Skills', 'early-childhood-educator', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'early-childhood-educator'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'How Young Children Actually Learn',
   'Explain why young children learn best through play, repetition, and concrete hands-on activity rather than instruction and drills.',
   'A young child''s attention span is genuinely short, and abstract explanation rarely sticks the way a hands-on activity does - a song, a physical game, or a story with repetition teaches far more than a lecture-style explanation ever will at this age. Designing around how children this age actually engage, rather than around what is easiest to deliver, is the core skill of this pathway.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Designing an Age-Appropriate Activity',
   'Design a simple activity matched to a specific age group''s real attention span, motor skills, and interests.',
   'An activity built for a 3-year-old and one built for a 6-year-old need to be genuinely different, not the same activity simplified or extended - attention span, fine motor control, and what actually interests a child shift a lot across these early years. Starting from "what can a child this specific age actually do and enjoy" produces a far better activity than starting from "what do I want to teach."',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Using AI-Generated Activity Content Safely and Carefully',
   'Use an AI tool to help generate activity ideas or materials while applying strict review before anything reaches a child.',
   'AI-generated activity content - a story, an image, a game idea - can be a genuinely useful starting point, but it must always be reviewed by the educator before it reaches a child, never shown directly and unverified. Checking generated content for age-appropriateness, accuracy, and anything subtly inappropriate or biased is a required step, not an optional one, given the audience is young children.',
   'Never show AI-generated content (text, images, or activity instructions) directly to a child without reviewing it yourself first - treat every AI output as a draft that needs a human check before it is ever used with a child.',
   'ai_drafted'),
  (4::smallint,
   'Recognizing Developmental Concerns and When to Refer',
   'Notice signs that a child''s development may need specialist attention, and know that noticing is the educator''s role - diagnosing is not.',
   'An early childhood educator sees many children at a similar age and is often the first to notice when a child''s development (speech, social interaction, motor skills) looks different from what is typical for that age. Noticing and gently raising this with a parent, or referring to someone qualified, is valuable and appropriate; attempting to diagnose a condition is not the educator''s role.',
   'Never attempt to diagnose a developmental or medical condition - raise a concern with the child''s parent or guardian and refer to a qualified specialist.',
   'ai_drafted'),
  (5::smallint,
   'Working With Parents and Caregivers as Partners',
   'Communicate with a child''s parent or caregiver as a partner in the child''s learning, not as an outside authority telling them what to do.',
   'A parent knows their own child far better than an educator meeting them for an hour a day ever will - sharing what was noticed in an activity, and asking what the parent sees at home, builds a real partnership instead of a one-way lecture. This is especially important when raising any concern - framing it as "here''s what I noticed, what do you think" works far better than framing it as a verdict.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'early-childhood-educator'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An early childhood educator spends the day running play-based activities matched to a specific age group, carefully reviewing any AI-generated content before it ever reaches a child, noticing (without diagnosing) when something needs a specialist''s attention, and partnering with parents on what they are each seeing.',
  ARRAY['Understanding how young children actually learn (play, repetition, hands-on)', 'Designing activities matched to a specific age group', 'Reviewing AI-generated content carefully before it reaches a child', 'Noticing developmental concerns and referring rather than diagnosing', 'Partnering with parents and caregivers'],
  'NextVillage teaches this through a dedicated foundations course. There is no separate practice tool for this pathway - its audience is young children themselves, so practice happens in real settings with real children, guided by what this course teaches.',
  'Start with the foundations course',
  '/trades/early-childhood-educator',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'early-childhood-educator'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Early Childhood Educator foundations course: how young children learn, age-appropriate activity design, safe use of AI-generated content, recognizing concerns, and partnering with parents.', '/trades/early-childhood-educator')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'early-childhood-educator'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
