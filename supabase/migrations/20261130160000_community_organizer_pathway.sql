-- Community Organizer — reuses the existing AI Ambassadors tool
-- (/community-impact/ai-ambassadors) and its certification as-is. That tool
-- is already a role-play/objection-handling simulator (student explains
-- something new to a skeptical community-member AI persona, handles their
-- real objections, gets evaluated on communication/persuasion/follow
-- through) — a direct structural match for an organizer's actual job:
-- explaining an idea clearly and responding to real doubt, not a scripted
-- answer. No new practice code needed.
--
-- Set straight to `live` (not `foundation_exists`), same pattern as AI
-- Agent Engineer and Community AI Health Worker: a complete module +
-- certification already exists, this migration only adds the foundations
-- course. Foundations content focuses on the organizing steps that come
-- BEFORE the persuasion conversation AI Ambassadors already practices:
-- listening for a community's real concern, and turning an explained idea
-- into coordinated, measurable action.

UPDATE public.pathways
SET slug = 'community-organizer', curriculum_status = 'live'
WHERE name = 'Community Organizer';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Community Organizer', 'Learn to listen for a community''s real concern, explain a new idea clearly, and turn individual concerns into coordinated, measurable action.', 'Trade Skills', 'community-organizer', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'community-organizer'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What a Community Organizer Actually Does',
   'Explain the core job of a community organizer - turning a shared concern into coordinated action - and why listening comes before persuading.',
   'A community organizer''s job is to help a community act together on something it already feels, not to bring in an outside agenda and convince people to care about it. That means the real first skill is listening, not speaking - deciding what a community should want, instead of discovering what it already wants, is the single most common way organizing efforts fail to get real buy-in.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Finding the Real Concern, Not the Assumed One',
   'Use simple one-on-one listening techniques to find out what a community actually wants, rather than assuming it.',
   'A real one-on-one conversation finds genuine motivation far better than a survey or a show of hands - people open up differently in a direct conversation. Open questions ("what''s been frustrating about X lately") surface the real concern; leading questions ("don''t you think we need Y") just confirm what the organizer already assumed.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Explaining Something New and Handling Real Doubt',
   'Explain a new idea or tool clearly to someone skeptical, and respond to their actual objection instead of a scripted answer.',
   'A skeptical person''s real objection is rarely the one an organizer rehearsed for - it is usually tied to something specific in their own experience (a past disappointment, a practical worry, a fear about cost or safety). Answering the objection actually raised, instead of redirecting to a prepared talking point, is what builds trust instead of eroding it.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Turning Individual Concern into Coordinated Action',
   'Describe how an organizer moves from individual conversations to a shared meeting and a concrete, achievable first action.',
   'Once several people share a real concern, the next step is bringing them together to agree on one concrete, achievable first action - not an abstract long-term goal. A first action that is too big discourages the group before it starts; a small, real, visible win builds the trust needed to take on something bigger next.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Measuring Whether It Actually Worked',
   'Define a simple, honest way to know whether a community action achieved what it set out to do.',
   'Deciding what success looks like BEFORE starting an action, not after, is what keeps an organizer honest about whether it actually worked. A single simple, specific measure (did the clinic''s wait time actually drop; did the requested repair actually happen) is more useful than a vague sense that "it went well."',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'community-organizer'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A community organizer spends the day listening for what a community actually cares about, explaining new ideas clearly to skeptical neighbors, and turning individual concerns into a coordinated, achievable plan.',
  ARRAY['Listening to find a community''s real concern', 'Explaining a new idea clearly and handling real objections', 'Turning individual concerns into a coordinated plan', 'Running a simple, achievable first action', 'Honestly measuring whether an action worked'],
  'NextVillage teaches this through a dedicated foundations course, then real practice through the existing AI Ambassadors tool - a role-play simulator where you explain an idea and handle a skeptical community member''s real objections, with its own certification.',
  'Start with the foundations course',
  '/trades/community-organizer',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'community-organizer'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Community Organizer foundations course: listening for real concerns, explaining ideas clearly, coordinating action, and measuring results.', '/trades/community-organizer'),
  (2::smallint, 'Practice with AI Ambassadors', 'Explain an idea to a skeptical AI community-member persona and handle their real objections, applying what you learned.', '/community-impact/ai-ambassadors'),
  (3::smallint, 'Certify what you learned', 'Prove what you learned through the AI Ambassadors certification.', '/community-impact/ai-ambassadors/certification')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'community-organizer'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
