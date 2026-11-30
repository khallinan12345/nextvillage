-- New career pathway, requested directly by Kevin: Internet of Things (IoT)
-- Technician — "learning through AI, maybe using simple AI." Unlike the four
-- prior pathways this session, this one did NOT already exist in the seeded
-- catalog (confirmed: no IoT/sensor/hardware pathway anywhere in `pathways`).
-- It is added here as a brand-new catalog entry, not just wired up.
--
-- Scope, matching Kevin's own framing ("just put this on your pathway
-- elements"): foundations only. A code search turned up zero existing
-- hardware/IoT content and zero existing "simple AI" (rule-based/threshold)
-- teaching content anywhere in the app — the practice side would need a
-- genuinely new tool, which is intentionally NOT built here. curriculum_note
-- and the deep-dive's curriculum_connection say so plainly rather than
-- quietly leaving practice out.
--
-- Core content idea, since Kevin asked for this to be taught through AI and
-- to touch on simple AI specifically: contrast a plain rule/threshold ("if
-- soil moisture < 30%, turn on the pump") with a small on-device AI model
-- and with the large cloud AI models used elsewhere on NextVillage — real
-- deployed IoT in resource-constrained settings overwhelmingly uses the
-- simple-rule approach, which is a useful, concrete lesson in itself.

INSERT INTO public.pathways (cluster_key, cluster_label, name, community_impact, ai_integration, curriculum_status, curriculum_note, slug)
SELECT 'tech', 'Technology & AI', 'Internet of Things (IoT) Technician',
  'Connects schools, clinics, farms, and small businesses to simple, affordable sensors and automation.',
  'Learns through an AI tutor; compares simple rule-based logic, small on-device AI models, and large cloud AI models.',
  'foundation_exists',
  'Foundations course only — no dedicated practice tool exists yet for this pathway (added 2026-11-30).',
  'iot'
WHERE NOT EXISTS (
  SELECT 1 FROM public.pathways WHERE cluster_key = 'tech' AND name = 'Internet of Things (IoT) Technician'
);

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Internet of Things (IoT) Technician', 'Learn what makes a device IoT, what sensors can and cannot sense, and how to decide between simple rules, small AI models, and large AI models.', 'Trade Skills', 'iot', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'iot'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What the Internet of Things Actually Is',
   'Explain what makes a device "IoT" - a sensor, a network connection, and a way to act on what it senses - and give three real community examples.',
   'Every IoT device, however complicated it looks, is really just three steps repeating: Sense (a sensor reads something real - temperature, moisture, light, motion, water level), Connect (that reading travels over a network - WiFi, SMS/GSM, or Bluetooth - to somewhere it can be seen or acted on), and Act (something happens automatically, or a person gets alerted). Real community examples: a soil-moisture sensor timing irrigation, a water-level sensor on a borehole tank, a temperature sensor keeping watch on a clinic''s vaccine fridge, a solar panel''s charge-monitoring sensor.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Sensors, Data, and What a Device Can Actually Sense',
   'Identify what common, affordable sensors can and cannot reliably measure, and explain why a sensor''s reading is never perfect.',
   'Common affordable sensors - temperature, humidity, soil moisture, motion (PIR), light, water level, current/voltage - each have real limits: temperature sensors drift over time, soil-moisture readings are thrown off by salinity, motion sensors give false triggers from wind or animals. The key lesson is that a sensor only gives a reading - deciding what that reading actually means, and what to do about it, is a separate step, which is exactly what topic 3 covers.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Simple AI vs. Large AI: Rules, Thresholds, and Small On-Device Models',
   'Distinguish a simple rule/threshold ("if moisture is below 30%, turn on the pump") from a small on-device AI model, and explain why most real IoT devices use the simpler approach.',
   'A simple threshold rule is explainable, cheap, reliable, and does not need constant internet - which is exactly why most real IoT devices deployed in resource-constrained settings use one, instead of anything resembling the large cloud AI models used elsewhere on NextVillage. A step up from a plain rule is a small "on-device" AI model (sometimes called TinyML) - small enough to run on a cheap microcontroller, useful when a pattern is too complex for a single threshold (for example, recognizing an unusual vibration pattern). Choosing the simplest tool that actually works is good engineering, not a lesser choice.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Designing a Simple Automation: If This, Then That',
   'Design a complete, testable automation rule for a real community problem, including what should happen if the sensor itself fails.',
   'A good automation rule has three parts: the condition (what triggers it), the action (what happens), and a fail-safe (what happens if the sensor goes silent or gives no reading at all). Real examples: a streetlight that turns on at low light, an irrigation pump that turns on below a moisture threshold with a backup timer cutoff, a vaccine-fridge sensor that SMS''s a clinic worker if the temperature rises too high.',
   'Never design a fail-safe that assumes "no data" means "everything is fine" - a vaccine fridge sensor that goes silent and is assumed safe can cause real harm. Always design explicitly for what happens when a sensor stops reporting, not only for when it reports a problem.',
   'ai_drafted'),
  (5::smallint,
   'Keeping Connected Devices Safe: Data and Basic Security',
   'Describe basic data-privacy and security practices for a connected device, and explain why a sensor can be a privacy risk, not just a technical one.',
   'Every connected device needs its default password changed before real use - a device left on factory settings is the single most common way IoT devices get compromised. Separately, any sensor that can observe or infer something about a specific person - motion, camera, microphone - is collecting personal data, not just technical data, and needs the same care around consent and purpose that any other personal data collection does.',
   'Never deploy a sensor that can observe or infer information about a specific person (motion, camera, microphone) without that person''s, or their guardian''s, knowledge and consent.',
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'iot'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An IoT technician spends the day connecting simple sensors to a network, deciding whether a plain rule or a small AI model is the right fit for the job, designing automations that fail safely, and thinking through who else can see the data a connected device collects.',
  ARRAY['Understanding what makes a device IoT: sense, connect, act', 'Knowing what common sensors can and cannot reliably measure', 'Choosing between simple rule-based logic, small on-device AI models, and large AI models', 'Designing automation rules that fail safely', 'Basic data privacy and security for connected devices'],
  'NextVillage teaches this through a dedicated foundations course taught by an AI tutor. There is no dedicated hands-on practice tool for this pathway yet - that is a planned next step once this foundations course has been reviewed.',
  'Start with the foundations course',
  '/trades/iot',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'iot'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the IoT Technician foundations course: what makes a device IoT, sensors and their limits, simple rules vs. small and large AI models, safe automation design, and basic device security.', '/trades/iot')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'iot'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
