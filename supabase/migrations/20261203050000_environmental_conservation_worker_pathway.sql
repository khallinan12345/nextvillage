-- Environmental Conservation Worker — foundations only. This role's real
-- scope (satellite/sensor land-health monitoring, field diagnosis of water
-- and soil degradation, balancing shared-resource use with a community,
-- and escalating illegal extraction) is distinct enough from the existing
-- casebook tools (Agriculture Consultant's per-farm crop/pest/soil advice,
-- Fishing Consultant's per-fisher advice) that reusing either would be a
-- stretch, not a genuine fit, unlike Electronics Repair -> Computer Repair
-- or Designer -> Entrepreneurship Consultant. No new practice tool is built
-- this session either, so this pathway stays foundations-only for now,
-- same shape as Community Organizer and Designer before their own
-- practice-tool reuse was identified.
--
-- One real safety note belongs here: encountering illegal logging, mining,
-- or dumping in the field carries a genuine personal-risk dimension (the
-- people doing it may be organized and may react badly to being confronted)
-- - the foundations content treats this directly, the same level of care
-- given to Social Worker's escalation guidance.

UPDATE public.pathways
SET slug = 'environmental-conservation-worker', curriculum_status = 'foundation_exists'
WHERE name = 'Environmental Conservation Worker';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Environmental Conservation Worker', 'Learn to use AI satellite and sensor tools to monitor land health, recognize signs of water/soil/forest degradation in the field, balance community needs with conservation, and know when to escalate.', 'Trade Skills', 'environmental-conservation-worker', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'environmental-conservation-worker'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'Protecting a Shared Resource: What Makes This Role Different',
   'Explain why protecting water, forest, and soil that a whole community shares is a different job from advising one farmer or fisher about their own land or catch.',
   'A farmer''s field or a fisher''s catch belongs to them; a river, a shared forest, or the water table underneath a village belongs to everyone and no one in particular - which is exactly why it is so easy for it to be degraded one small decision at a time, with no single person responsible. An Environmental Conservation Worker''s real job is protecting that shared resource for the whole community''s future, which means thinking in years and across the whole watershed or forest, not just one field''s season.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Using AI Satellite and Sensor Tools to Monitor Land Health',
   'Use AI-analyzed satellite imagery and sensor data as an early-warning tool for deforestation, soil erosion, and water-quality trends, while understanding what these tools can and cannot see.',
   'Satellite imagery, analyzed over time by AI, can flag a newly cleared patch of forest or a shrinking water body days or weeks before it would be obvious walking the ground - genuinely valuable for catching a problem early across an area too large to patrol on foot. But it is a support tool, not a verdict: a flagged area still needs an actual field visit to confirm what is really happening (legal clearing vs. illegal logging, drought vs. a new dam upstream) before anyone acts on it.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Recognizing Degradation in the Field: Water, Soil, and Forest',
   'Identify the concrete, observable warning signs of water pollution, soil erosion, and forest degradation during an actual field visit.',
   'Water warning signs: unusual color or smell, foam that does not come from soap, a sudden fish die-off, or livestock and people getting sick after using a specific water source. Soil warning signs: a new gully forming after rain, exposed bare patches where plant cover used to hold the ground, or visibly thinner topsoil along a slope. Forest warning signs: fresh cut stumps in a protected or shared area, cleared patches with no replanting, or smoke from land being burned to clear it. Any one of these, spotted early, is far easier and cheaper to address than once it has spread.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Balancing Real Community Needs With Conservation',
   'Explain why lasting conservation work means finding a sustainable practice with a community, not simply telling people to stop using a resource they depend on.',
   'People cut wood for fuel, fish a river, and farm cleared land because they need to live, not out of carelessness - a conservation worker who only tells people to stop, with no real alternative, will be ignored or resented, and rightly so. The real skill is finding a sustainable middle path with the community itself (a woodlot instead of cutting old forest, a fishing season instead of a total ban, erosion-control planting that still leaves usable land) - the same listening-first approach a community organizer uses, applied to a resource problem instead of a service problem.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Reporting, Escalating, and Your Own Safety',
   'Recognize which problems can be addressed through community conversation alone, which need to be reported to local authorities, and how to protect your own safety around illegal resource extraction.',
   'A single farmer clearing a small plot without knowing the impact is usually a conversation, not a report. Industrial-scale pollution, illegal large-scale logging or mining, and organized poaching are beyond what one worker should try to resolve alone - these need to be reported to the appropriate local or environmental authority, with clear documentation of what was observed, where, and when. Confronting people actively engaged in illegal extraction directly and alone is a real personal safety risk - these operations are sometimes organized and can react badly to being confronted on-site.',
   'Never personally confront people actively engaged in illegal logging, mining, or dumping - document what you observed from a safe distance and report it through the proper authority instead of intervening directly.',
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'environmental-conservation-worker'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An Environmental Conservation Worker spends the day using AI satellite and sensor tools to watch for early warning signs across a shared forest, river, or water table, confirming what they find in the field, and working with the community itself to find a sustainable path forward rather than just enforcing a ban.',
  ARRAY['Understanding why a shared resource needs different protection than private land', 'Using AI satellite/sensor monitoring as an early-warning support tool', 'Recognizing field warning signs: water, soil, and forest degradation', 'Finding a sustainable practice with a community, not just telling people to stop', 'Reporting and escalating safely, without personally confronting illegal extraction'],
  'NextVillage teaches this through a dedicated foundations course. There is no existing practice tool for this pathway yet - its real scope (shared-resource monitoring and field diagnosis across water, soil, and forest) is different enough from the per-farmer and per-fisher casebook tools that reusing either would not be a genuine fit.',
  'Start with the foundations course',
  '/trades/environmental-conservation-worker',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'environmental-conservation-worker'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Environmental Conservation Worker foundations course: protecting a shared resource, AI satellite/sensor monitoring, field diagnosis, balancing community needs, and safe escalation.', '/trades/environmental-conservation-worker')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'environmental-conservation-worker'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
