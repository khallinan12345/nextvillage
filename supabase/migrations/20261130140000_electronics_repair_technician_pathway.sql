-- Sixth pathway built on the generic trade-curriculum engine. Electronics
-- Repair Technician reuses the EXISTING Computer Repair practice tool
-- (/community-impact/computer-repair) as-is — its DeviceType already
-- includes 'smartphone' and 'tablet' alongside 'laptop'/'desktop', so the
-- same casebook already covers general electronics repair, not just
-- computers. No new practice code needed.
--
-- Foundations content is written to be genuinely distinct from Computer
-- Repair Technician's own 5 topics (safety/toolkit, power/startup
-- diagnosis, software/performance diagnosis, hardware basics, talking with
-- the customer) rather than duplicating them: this pathway's framing is
-- repair economics and e-waste reduction, phone/appliance-specific failure
-- modes (battery swelling, water damage), the extra electrical hazard of
-- mains-powered appliances (capacitor charge retention), and the honest
-- repair-vs-refer judgment call. This is also the first pathway this
-- session whose own content carries a real electrical-safety stake (mains
-- power, lithium batteries) — the safety_notes reflect that directly,
-- matching the level of care given to Animal Health Worker's veterinary
-- escalation guidance.

UPDATE public.pathways
SET slug = 'electronics-repair', curriculum_status = 'foundation_exists'
WHERE name = 'Electronics Repair Technician';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Electronics Repair Technician', 'Learn to diagnose and safely repair phones and small appliances, handle batteries and mains power safely, and judge when a repair is worth it.', 'Trade Skills', 'electronics-repair', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'electronics-repair'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'Why Repair Matters: Extending Device Life and Reducing E-Waste',
   'Explain why repairing a phone or small appliance, instead of replacing it, matters economically for the owner and environmentally for the community.',
   'Electronic waste is one of the fastest-growing waste streams anywhere, and most of it still has real repair value left in it. A repaired device keeps money in a household that would otherwise go toward a full replacement, and repair work itself is a real, ongoing source of income - the device repair economy is not a fallback, it is a legitimate trade. Every repair that succeeds is also one less device thrown away.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Diagnosing Common Problems in Phones and Small Appliances',
   'Identify common failure patterns - battery/charging, screen/display, won''t power on, water damage - across phones and small household appliances.',
   'Battery problems show up as rapid drain, the device dying far above 0%, or physical swelling. Charging problems are often the port itself (lint, corrosion, bent pins) rather than the battery. A device that won''t power on should be checked in order: power source first, then battery, then internal fault - checking in the wrong order wastes time and can mask the real issue. Water damage needs its own response: power off immediately, never charge or power on to "test" it, and let it fully dry first - a phone submerged in a bag of rice is not a reliable drying method, despite how often people recommend it; airflow and, where available, a desiccant like silica gel packets do more.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Opening a Device Safely: Tools, ESD, and Battery Handling',
   'Use the right tools and precautions to open a phone or small appliance without causing further damage.',
   'A basic precision screwdriver set and plastic prying tools (not metal, which can short a circuit) are the minimum real toolkit. Keeping tiny screws organized by the section they came from avoids the single most common self-inflicted repair mistake: a device that will not go back together correctly. Static electricity can silently damage internal components, so basic anti-static habits (touching a grounded metal surface before handling the open circuit board) matter even without special equipment.',
   'A swollen or punctured lithium battery is a real fire risk - never puncture, bend, or apply heat to one. If a battery is swollen, isolate it away from flammable material immediately and recommend proper disposal rather than putting it in ordinary trash.',
   'ai_drafted'),
  (4::smallint,
   'Mains-Powered Appliances: Extra Electrical Safety',
   'Apply the extra safety steps a mains-powered appliance needs, beyond what a battery-powered phone requires.',
   'A phone''s battery holds a small, relatively safe charge. A mains-powered appliance (an iron, a fan, a radio) is different: some internal parts, especially capacitors, can hold a dangerous electrical charge even after the appliance is unplugged and the power is off. Moisture and mains electricity together are a serious combination - a wet mains-powered appliance should never be powered on to test it.',
   'Always unplug a mains-powered appliance and wait before opening it - some internal parts (capacitors) can still hold a dangerous charge after power is removed. When unsure whether a charge has safely discharged, don''t proceed - refer the device to someone with the right equipment instead of risking a shock.',
   'ai_drafted'),
  (5::smallint,
   'Repair or Refer: Honest Judgment and Setting Expectations',
   'Decide when a repair is worth doing, when to refer it elsewhere, and communicate that decision honestly with the device''s owner.',
   'A repair that costs nearly as much as a replacement device usually is not worth doing, and saying so honestly - even when it means losing the job - is what builds a repair business real trust and repeat customers. Some faults (a motherboard-level repair, a specialized appliance part) are beyond a given technician''s tools or skill, and referring those instead of guessing protects both the device and the technician''s reputation. A phone holds very personal information - treat it with the same respect for privacy as any other sensitive material, and never look through someone''s personal content beyond what the diagnosis actually requires.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'electronics-repair'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An electronics repair technician spends the day diagnosing failures in phones and small household appliances, handling batteries and mains power safely, and helping a customer decide honestly whether a repair is worth doing.',
  ARRAY['Diagnosing common phone and small-appliance failures', 'Safely opening devices and handling lithium batteries', 'Extra electrical safety for mains-powered appliances', 'Judging when to repair vs. refer, and pricing fairly', 'Protecting a customer''s personal data and privacy'],
  'NextVillage teaches this through a dedicated foundations course, then real practice through the existing Computer Repair casebook tool - its device types already include smartphones and tablets alongside computers, so the same tool fits this trade directly.',
  'Start with the foundations course',
  '/trades/electronics-repair',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'electronics-repair'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Electronics Repair Technician foundations course: repair economics, phone/appliance diagnosis, battery and mains-power safety, and honest repair-or-refer judgment.', '/trades/electronics-repair'),
  (2::smallint, 'Practice with the repair casebook', 'Register a real customer''s phone, tablet, or other device and practice real diagnosis and triage, applying what you learned, in the Computer Repair casebook tool.', '/community-impact/computer-repair')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'electronics-repair'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
