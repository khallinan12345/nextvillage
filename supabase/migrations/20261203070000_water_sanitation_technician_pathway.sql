-- Water & Sanitation Technician — foundations only. This role's real scope
-- (water treatment/distribution fundamentals, sanitation infrastructure,
-- AI water-quality sensor analytics, and recognizing/escalating
-- contamination and waterborne-disease risk) is distinct from every
-- existing casebook tool on this platform, so reusing one would be a
-- stretch, not a genuine fit. No new practice tool is built this session
-- either, so this pathway stays foundations-only for now, same shape as
-- Electrician and Environmental Conservation Worker before it.
--
-- The catalog's own seeded framing drives two of the five topics directly:
-- community_impact ("Clean water access for the whole community") and
-- ai_integration ("AI water-quality sensor analytics in practice").
--
-- Real safety notes belong here: handling contaminated water/waste
-- carries direct disease risk (the same level of care given to Nurse's
-- infection-control topic), and over- or under-dosing a water treatment
-- chemical like chlorine is a real safety hazard, not just a quality
-- issue — treated with the same care given to Electrician's de-energize
-- discipline and AI Automation Technician's mains-safety notes.

UPDATE public.pathways
SET slug = 'water-sanitation-technician', curriculum_status = 'foundation_exists'
WHERE name = 'Water & Sanitation Technician';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Water & Sanitation Technician', 'Learn how safe water and sanitation systems actually work, how to use AI water-quality sensor analytics, and how to recognize and safely escalate contamination and waterborne-disease risk.', 'Trade Skills', 'water-sanitation-technician', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'water-sanitation-technician'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'Why Clean Water and Sanitation Protect a Whole Community',
   'Explain why safe water and sanitation are shared public-health infrastructure, and describe the Water & Sanitation Technician''s real scope of work.',
   'Unsafe water and poor sanitation are among the leading causes of preventable illness and death worldwide, especially for young children - a single contaminated well or failed latrine can sicken an entire neighborhood, not just one household. A Water & Sanitation Technician''s real work spans water supply (wells, pumps, treatment, distribution), sanitation infrastructure (latrines, septic systems, safe waste disposal), and water-quality testing - all three exist to break the chain between human and animal waste and the water people drink, cook with, and bathe in.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Using AI Water-Quality Sensor Analytics',
   'Use AI-analyzed water-quality sensor data (turbidity, pH, and contamination indicators) as a monitoring tool, while understanding what it can and cannot confirm on its own.',
   'Sensors that continuously track turbidity (cloudiness), pH, and chemical indicators, analyzed by AI, can flag a water source trending toward unsafe days before anyone falls ill - valuable for catching slow contamination (a failing filter, a cracked pipe letting in runoff) early. But sensor data is a screening tool, not a lab result: confirming actual bacterial contamination (like E. coli) still requires a proper water test, and any sensor flag serious enough to act on should be confirmed before telling a community their water is unsafe or safe.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Water Treatment and Distribution Fundamentals',
   'Explain the core steps that make water safe to drink (filtration and disinfection) and the safe-dosing discipline that chemical disinfection requires.',
   'Making water safe typically means removing visible particles (filtration) and then killing remaining pathogens (disinfection, most often with chlorine) - both steps matter, since disinfecting cloudy water without filtering it first lets pathogens hide inside particles and survive. Chlorine dosing has a real safe range: too little leaves pathogens alive, too much makes water taste/smell unsafe and can itself irritate skin and eyes - correct dosing is measured and checked, never guessed. A treated water system that is cracked, improperly sealed, or distributes through a compromised pipe can still deliver contaminated water to a tap labeled "treated."',
   'Never guess a chlorine (or other disinfectant) dose - under-dosing leaves pathogens alive and over-dosing is a chemical safety hazard; always measure and verify against the correct dosing guide for the volume being treated.',
   'ai_drafted'),
  (4::smallint,
   'Sanitation Infrastructure: Latrines, Septic Systems, and Safe Waste Disposal',
   'Explain how latrines and septic systems safely separate human waste from water sources, and recognize the warning signs of a failing system.',
   'A well-built latrine or septic system keeps waste contained and breaking down away from any well, stream, or water table a community actually uses - placement relative to water sources matters as much as the structure itself. Warning signs of a failing system: standing wastewater on the surface, a strong persistent odor beyond normal use, or a nearby well or stream that starts testing positive for contamination it did not have before. A failing sanitation system near a water source is a genuine outbreak risk, not just an inconvenience, and is treated with real urgency.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Recognizing Contamination, Outbreak Signs, and Your Own Safety',
   'Recognize the field and community signs of water contamination or a waterborne-disease outbreak, know when to escalate to public health authorities, and protect your own safety when handling contaminated water or waste.',
   'A cluster of diarrheal illness, vomiting, or unexplained fever appearing across multiple households sharing the same water source is a potential outbreak signal, not a coincidence to wait out - this is escalated to local health authorities immediately, alongside documenting which water source(s) are shared by the affected households. Direct contact with contaminated water or waste is a real personal infection risk: appropriate gloves and hand hygiene after any contact, and never drinking from or tasting a water source being tested, are basic self-protection, not excess caution.',
   'Never handle sewage, septic waste, or water suspected of contamination without gloves and hand hygiene afterward, and never taste-test a water source to check it - treat any suspected contamination as a real infection risk to yourself, not just the community.',
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'water-sanitation-technician'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A Water & Sanitation Technician spends the day checking AI-analyzed water-quality sensor readings, verifying treatment systems are dosed and running correctly, inspecting sanitation infrastructure for failure signs, and watching for any cluster of illness that might signal a contamination outbreak.',
  ARRAY['Understanding why clean water and sanitation protect a whole community', 'Using AI water-quality sensor analytics as a screening tool', 'Water treatment and safe disinfectant dosing', 'Recognizing failing sanitation infrastructure', 'Recognizing outbreak signs and escalating safely'],
  'NextVillage teaches this through a dedicated foundations course. There is no existing practice tool for this pathway yet - its real scope (water treatment, sanitation infrastructure, and outbreak recognition) is different enough from the platform''s other casebook tools that reusing one would not be a genuine fit.',
  'Start with the foundations course',
  '/trades/water-sanitation-technician',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'water-sanitation-technician'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Water & Sanitation Technician foundations course: why clean water and sanitation matter, AI water-quality sensor analytics, treatment and dosing fundamentals, sanitation infrastructure, and outbreak recognition.', '/trades/water-sanitation-technician')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'water-sanitation-technician'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
