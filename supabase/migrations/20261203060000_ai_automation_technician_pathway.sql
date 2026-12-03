-- AI Automation Technician — builds directly on the IoT Technician
-- pathway's real hands-on kit (Raspberry Pi boards, sensors, and a basic
-- electronics kit, per Kevin's direct instruction), the same relationship
-- Electronics Repair Technician has to Computer Repair Technician's
-- practice tool: same physical kit, genuinely distinct foundations
-- content. IoT Technician teaches the fundamentals (sense/connect/act,
-- what sensors can and cannot measure, simple rules vs. small/large AI
-- models, basic GPIO wiring). This pathway goes further: designing a real
-- AI-driven automation end to end, safely adding a physical action
-- (actuator/relay) instead of just sensing, and the monitoring/oversight a
-- deployed automation needs.
--
-- The catalog's own seeded description also covers business-tool
-- automation (invoicing, scheduling, inventory) — topic 1 below keeps that
-- framing honest rather than silently dropping it, but the real hands-on
-- practice (the Pi/sensor/electronics kit) is physical-automation-based,
-- since that is the lab this pathway actually has.
--
-- One real safety topic here that IoT Technician's own content does not
-- cover: using a relay to let an automation switch a mains-powered device
-- (a lamp, a fan, a pump) is a common and genuinely useful next step from
-- "blink an LED," and also a real electrical-safety topic in its own
-- right - treated with the same care given to Electrician's de-energize
-- discipline.

UPDATE public.pathways
SET slug = 'ai-automation-technician', curriculum_status = 'foundation_exists',
    curriculum_note = 'Foundations course plus real hands-on practice with the same Raspberry Pi/sensor/electronics kit used by the IoT Technician pathway (added 2026-12-03). No dedicated software practice tool yet.'
WHERE name = 'AI Automation Technician';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'AI Automation Technician', 'Learn to design a real AI-driven automation end to end, safely add a physical action with a relay or actuator, and monitor and troubleshoot a deployed automation — building on the IoT Technician foundations with real hands-on practice.', 'Trade Skills', 'ai-automation-technician', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'ai-automation-technician'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'The AI Automation Technician''s Two Worlds: Physical and Business-Tool Automation',
   'Describe the two settings AI-driven automation shows up in - physical/IoT automation and business software automation - and explain which one this foundation''s hands-on practice focuses on.',
   'AI-driven automation shows up in two real settings: physical automation (a sensor and an AI model deciding when something should happen in the real world - irrigation, security, equipment monitoring) and business software automation (AI tools handling invoicing, scheduling, or inventory for a local business, with no physical hardware involved at all). Both are real, in-demand work. This foundation''s hands-on practice uses the same real Raspberry Pi, sensors, and electronics kit as the IoT Technician pathway, because that is the lab actually available - this pathway assumes the IoT Technician foundations (sense/connect/act, sensor limits, simple rules vs. AI, basic GPIO wiring) and builds past them toward a complete AI-driven automation.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Designing a Real AI-Driven Automation, End to End',
   'Design a complete automation project that genuinely needs an AI model''s judgment, not just a simple threshold rule, and explain the honest case for each choice.',
   'A simple threshold rule works when the decision is one clear number crossing one clear line - IoT Technician already covers that. An AI model earns its place when the decision is genuinely more complex: recognizing a pattern across multiple sensor readings over time, or classifying something a single number cannot capture (is this motion a person or a swaying branch; is this vibration pattern normal machine operation or an early warning sign). A good design names the real decision being automated, why a simple rule falls short for it specifically, and what the AI model''s output actually triggers.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Safely Adding a Real Action: Actuators, Relays, and Mains Safety',
   'Use a relay or simple actuator to let an automation safely act on something physical, and apply the extra electrical-safety discipline a relay-switched mains device requires.',
   'A relay is an electrically-controlled switch - it lets a small, safe signal from a Raspberry Pi''s GPIO pin switch a separate, often much higher-power circuit, which is exactly how a tiny board ends up able to turn on a real lamp, fan, or pump. Testing a new automation with a low-voltage actuator first (a small motor, a buzzer, an LED) before ever wiring it to anything mains-powered is the safe default. Wiring a relay to a mains-powered device adds the same real electrical risk Electrician''s foundations course covers (shock, fire from a bad connection) on top of the electronics risk - this is not a "just like the LED" step, it is a meaningfully bigger safety responsibility.',
   'Never wire a relay to a mains-powered device without understanding real mains electrical safety first - verify the relay module''s rated voltage/current before using it, keep mains-side wiring fully enclosed and insulated, and when in doubt, keep the automation''s action on a low-voltage actuator instead.',
   'ai_drafted'),
  (4::smallint,
   'Monitoring and Troubleshooting a Deployed Automation',
   'Set up basic logging for a deployed automation and work through the common failure modes a real technician actually encounters in the field.',
   'A deployed automation needs a simple log of what it sensed and what it did - without one, a silent failure (a sensor that stopped reporting, an action that silently stopped firing) can go unnoticed for a long time. Common real failure modes: lost network connectivity, a sensor reading that drifts out of its normal range over time, a relay or actuator that physically sticks, and power loss or a weak battery. Working through these in a structured order, rather than guessing, is the same diagnostic discipline Computer Repair and Electronics Repair already teach, applied to a connected device instead of a standalone one.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Trust and Oversight: When Automation Shouldn''t Decide Alone',
   'Design a human-override path for an automation controlling something with real consequences, and explain why full unsupervised automation is the wrong choice for high-stakes decisions.',
   'An automation controlling a low-stakes action (a decorative light) can safely run fully unsupervised; one controlling something with real consequences (irrigation water for a whole farm, a clinic''s vaccine fridge, a business''s stock orders) needs a human override path and a safe fallback for when the sensor data or the AI model''s judgment turns out to be wrong. The AI integration deciding "what to do" does not remove the need for a person to be able to step in, see what the system saw, and override it - the same oversight principle every AI-assisted pathway on this platform teaches, applied here to a physical system instead of a conversation.',
   'Never deploy a fully unsupervised automation on a system with real safety, financial, or health consequences without a working human-override path and a safe fallback for when the sensor or AI judgment is wrong.',
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'ai-automation-technician'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An AI Automation Technician spends the day designing an automation that genuinely needs an AI model''s judgment rather than a simple rule, safely wiring up the real action it takes (often through a relay), monitoring the deployed system''s logs for silent failures, and making sure a person can always step in and override it.',
  ARRAY['Designing an automation that genuinely needs AI, not just a simple rule', 'Safely adding a real physical action with a relay or actuator', 'Monitoring a deployed automation and catching silent failures', 'Troubleshooting common field failure modes', 'Designing human override paths for high-stakes automation'],
  'NextVillage teaches this through a dedicated foundations course, with real hands-on practice using the same Raspberry Pi, sensors, and electronics kit as the IoT Technician pathway (which this pathway assumes as a prerequisite foundation). There is no dedicated software practice tool for this pathway yet - the hardware itself, guided by the AI tutor, is the practice step for now.',
  'Start with the foundations course',
  '/trades/ai-automation-technician',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'ai-automation-technician'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the IoT Technician foundations first', 'This pathway builds directly on IoT Technician''s fundamentals (sense/connect/act, sensor limits, simple rules vs. AI, basic GPIO wiring) - work through that foundations course first if you haven''t already.', '/trades/iot'),
  (2::smallint, 'Learn the AI Automation Technician foundations', 'Work through this pathway''s own foundations course: designing a real AI-driven automation, safely adding a physical action, monitoring, and human-override design.', '/trades/ai-automation-technician'),
  (3::smallint, 'Build it with your kit', 'Using your Raspberry Pi and electronics kit, design and wire a real AI-driven automation and apply what you learned - ask the AI tutor to walk you through it step by step.', '/trades/ai-automation-technician')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'ai-automation-technician'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
