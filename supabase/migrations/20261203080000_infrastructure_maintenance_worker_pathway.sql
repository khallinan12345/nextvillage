-- Infrastructure Maintenance Worker — foundations only. This role's real
-- scope (routine inspection and basic repair across shared community
-- assets — public buildings, roads, solar installations, pumps —
-- prioritized by AI predictive-maintenance alerts, plus knowing when a
-- problem is beyond basic maintenance and needs a specialist) is distinct
-- from Electrician, Water & Sanitation Technician, and Solar Engineering,
-- which each own their own deeper specialist content. No new practice
-- tool is built this session, so this pathway stays foundations-only for
-- now, same shape as Electrician and Water & Sanitation Technician
-- before it.
--
-- The catalog's own seeded framing drives two of the five topics
-- directly: community_impact ("Keeps shared community assets running")
-- and ai_integration ("AI predictive-maintenance alerts in practice").
--
-- Real safety notes belong here: this worker encounters the same
-- electrical, height, and confined-space hazards that Electrician and
-- Water & Sanitation Technician cover in their own specialties — the
-- key judgment this foundation teaches is recognizing when a repair is
-- routine maintenance versus when it must be handed to that specialist.

UPDATE public.pathways
SET slug = 'infrastructure-maintenance-worker', curriculum_status = 'foundation_exists'
WHERE name = 'Infrastructure Maintenance Worker';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Infrastructure Maintenance Worker', 'Learn to inspect and maintain shared community infrastructure, use AI predictive-maintenance alerts to prioritize work, and know when a problem is beyond basic maintenance and needs a specialist.', 'Trade Skills', 'infrastructure-maintenance-worker', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'infrastructure-maintenance-worker'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'Why Shared Infrastructure Needs Regular Maintenance',
   'Explain why shared community assets - public buildings, roads, solar installations, pumps - need regular maintenance, and describe the Infrastructure Maintenance Worker''s real scope of work.',
   'Shared community infrastructure fails the same way anything does when neglected - slowly, then all at once - except when it fails, it is not one household affected but everyone who depends on that road, that building, or that pump. An Infrastructure Maintenance Worker''s real job is routine inspection and basic repair across whatever shared assets a community has, catching small problems (a loose connection, a cracked seal, a worn part) while they are still cheap and easy to fix, long before they become an expensive failure or a safety hazard.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Using AI Predictive-Maintenance Alerts',
   'Use AI-analyzed sensor and usage-pattern data to prioritize which infrastructure needs attention first, while understanding what a predictive alert can and cannot tell you.',
   'Sensors tracking vibration, temperature, runtime hours, or usage patterns, analyzed by AI, can flag equipment trending toward failure before it actually breaks down - genuinely useful for deciding what to inspect first when there is more infrastructure than time to check it all. But a predictive alert is a prioritization tool, not a diagnosis: it says "look at this soon," not "here is exactly what is wrong" - the actual cause still has to be found by a real inspection on site.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Routine Inspection and Basic Repair Discipline',
   'Apply a systematic inspection checklist to shared infrastructure, document findings clearly, and make basic repairs within the scope of routine maintenance.',
   'A systematic checklist - checking the same points in the same order every time - catches problems a quick glance misses, and a brief written record of what was checked and found makes the next inspection (by anyone) faster and more useful. Basic repairs - tightening a loose fitting, replacing a worn part with the correct spare, clearing a blockage - are squarely in scope; the same diagnostic discipline Computer Repair and Electronics Repair already teach (work through possible causes in order, do not guess) applies here just as well.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Safety Around Shared Infrastructure: Height, Confined Spaces, and Electrical Hazards',
   'Apply basic safety discipline when maintenance work involves height, confined spaces, or electrical systems, and explain why these hazards deserve extra caution.',
   'Working at height (a roof, a water tower) or in a confined space (a pump pit, an equipment vault) carries real fall and entrapment risk that routine ground-level maintenance does not - never attempted alone, and never without checking the space is safe to enter first (ventilation, secure footing, a way out). Infrastructure maintenance regularly runs into exposed wiring or powered equipment - the same mains-electrical risk Electrician''s foundations course covers - and the safe default when uncertain is always to treat a wire or connection as live until it is confirmed otherwise by someone qualified to check.',
   'Never enter a confined space (a pit, vault, or tank) or work at height alone, and never touch exposed wiring or powered equipment you are not certain is de-energized - when in doubt, stop and get a second person or a qualified specialist.',
   'ai_drafted'),
  (5::smallint,
   'Knowing When to Escalate: Routine Maintenance Versus a Specialist''s Job',
   'Recognize which problems a routine-maintenance worker should fix directly, and which must be escalated to a specialist (an electrician, a structural engineer, local authorities) or flagged as urgent.',
   'A loose fitting, a worn part, a simple blockage - fix it directly. A structural crack, a major electrical fault, or a failure that could put people at risk if it is wrong - that goes to the specialist who is actually trained and licensed for it, the same way Electrician''s own foundations course draws its line around real licensed electrical work. Escalating a problem that turns out to be minor costs a little time; treating a genuinely serious problem as routine can cost a lot more - when genuinely unsure, escalating is the right call, not an overreaction.',
   'Never attempt an electrical repair, structural fix, or any job beyond basic routine maintenance on your own judgment alone - escalate to the appropriate specialist (electrician, structural engineer, local authority) whenever a problem is, or might be, beyond that scope.',
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'infrastructure-maintenance-worker'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An Infrastructure Maintenance Worker spends the day checking AI predictive-maintenance alerts to decide what needs attention first, running systematic inspections of shared community assets, making routine repairs, and knowing exactly when a problem is serious enough to hand off to a specialist.',
  ARRAY['Understanding why shared infrastructure needs regular maintenance', 'Using AI predictive-maintenance alerts to prioritize inspection work', 'Systematic inspection and basic repair discipline', 'Safety around height, confined spaces, and electrical hazards', 'Knowing when to escalate to a specialist'],
  'NextVillage teaches this through a dedicated foundations course. There is no existing practice tool for this pathway yet - its real scope (routine maintenance across varied shared infrastructure) is broader and more general than the deeper specialist content Electrician, Water & Sanitation Technician, and Solar Engineering each already own.',
  'Start with the foundations course',
  '/trades/infrastructure-maintenance-worker',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'infrastructure-maintenance-worker'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Infrastructure Maintenance Worker foundations course: why shared infrastructure needs maintenance, AI predictive-maintenance alerts, inspection and repair discipline, safety around height/confined spaces/electrical hazards, and when to escalate to a specialist.', '/trades/infrastructure-maintenance-worker')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'infrastructure-maintenance-worker'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
