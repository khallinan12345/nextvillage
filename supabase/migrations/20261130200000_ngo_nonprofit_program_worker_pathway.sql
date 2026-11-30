-- NGO / Nonprofit Program Worker — foundations only, same pattern as
-- Nutrition & Public Health Educator and Vocational Skills Trainer. No
-- existing casebook tool fits an ongoing program's design, monitoring, and
-- reporting work. Distinct from Community Organizer (grassroots
-- listen-then-mobilize work, already wired to AI Ambassadors): this
-- pathway is about running an ongoing program with funders and stakeholders
-- to answer to, not a single organizing campaign.

UPDATE public.pathways
SET slug = 'ngo-nonprofit-program-worker', curriculum_status = 'foundation_exists'
WHERE name = 'NGO / Nonprofit Program Worker';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'NGO / Nonprofit Program Worker', 'Learn to design a program around a real community need, monitor whether it is actually working, and report impact honestly using AI tools.', 'Trade Skills', 'ngo-nonprofit-program-worker', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'ngo-nonprofit-program-worker'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What a Program Actually Needs to Succeed',
   'Define a program around a clear goal, a specific group of beneficiaries, and resources that are realistically available - not an aspirational scope.',
   'A program with a vague goal ("help the community") cannot be monitored or reported on honestly, because there is nothing specific to check against. A program scoped to what is actually fundable and staffable is far more likely to deliver something real than one scoped to an ideal that outruns its resources from day one.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Needs Assessment: Finding Out What a Community Actually Needs',
   'Gather real information about a community''s actual priorities before designing a program, rather than assuming what they need.',
   'A program designed from an outside assumption about what a community needs, instead of from direct conversation with that community, is one of the most common reasons programs fail to get real uptake. Needs assessment does not have to be elaborate - direct conversations with a representative range of the people a program is meant to serve usually surfaces the real priority faster than a formal survey.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Monitoring and Evaluation Basics: Knowing If a Program Is Actually Working',
   'Define a small number of concrete indicators, decided before a program starts, that will show whether it is actually achieving its goal.',
   'Picking what "success" looks like after a program has already started invites picking whatever looks good in hindsight - deciding the indicators in advance, before results come in, is what keeps an evaluation honest. A handful of concrete indicators (not a long list) tracked consistently is more useful than an impressive-sounding list that never gets checked.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Honest AI-Assisted Impact Reporting',
   'Use AI tools to help draft an impact report while keeping every number and claim grounded in what was actually measured.',
   'AI tools can speed up drafting a report''s structure and language, but they can also smooth over a gap in the real data with confident-sounding, ungrounded language if the person using them is not careful. Every number in a report should trace back to something actually measured; every claim should be checked against what the program can actually show, not what would look best to a funder.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Managing Limited Resources and Multiple Stakeholders',
   'Make fair tradeoffs between funders, beneficiaries, and staff when resources do not stretch to cover everything everyone wants.',
   'A program worker regularly sits between a funder''s expectations, a beneficiary community''s real needs, and a small staff''s real capacity - these do not always point the same direction. Being transparent with each group about what is and is not possible, rather than overpromising to any one of them, is what keeps a program''s relationships intact over time.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'ngo-nonprofit-program-worker'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An NGO or nonprofit program worker spends the day running a program scoped to real resources, checking whether it is actually achieving its goal against indicators set in advance, and keeping impact reports honest even under pressure to look good to a funder.',
  ARRAY['Scoping a program to a clear goal and realistic resources', 'Assessing real community needs instead of assuming them', 'Setting monitoring and evaluation indicators in advance', 'Using AI tools for reporting while keeping claims grounded in real data', 'Making fair tradeoffs between funders, beneficiaries, and staff'],
  'NextVillage teaches this through a dedicated foundations course. There is no separate casebook tool for this pathway - running, monitoring, and reporting on a program is the kind of ongoing work a foundations course can prepare someone for directly.',
  'Start with the foundations course',
  '/trades/ngo-nonprofit-program-worker',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'ngo-nonprofit-program-worker'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the NGO / Nonprofit Program Worker foundations course: scoping a program, needs assessment, monitoring and evaluation, honest AI-assisted reporting, and managing stakeholders.', '/trades/ngo-nonprofit-program-worker')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'ngo-nonprofit-program-worker'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
