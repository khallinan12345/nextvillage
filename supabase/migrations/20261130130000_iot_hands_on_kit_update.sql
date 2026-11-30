-- Follow-up to the IoT Technician pathway (20261130120000): Kevin confirmed
-- real Raspberry Pi boards and electronics kits will be available for this
-- pathway. That changes the earlier "no dedicated practice tool exists yet"
-- framing — a genuine hands-on practice option exists (the physical kit
-- itself), even though there is still no dedicated software/casebook tool.
--
-- This adds a 6th foundations topic on safely getting hands-on with the
-- actual hardware (Raspberry Pi GPIO basics, what's in a typical kit,
-- wiring a first simple circuit), updates the deep-dive's core skills and
-- curriculum_connection to reflect that real hardware is now available, and
-- adds a second plan step pointing back at the same AI-tutor foundations
-- page to walk through the hands-on build (no separate app page exists for
-- this yet, so the AI tutor is the guide).
--
-- The existing topics (1-5) and the deep-dive/plan-step row that were
-- already published stay published as-is - their content about sensors,
-- simple-vs-large AI, and automation design is unaffected by this addition.
-- The new topic and the deep-dive's updated text are set back to
-- `ai_drafted` so they go through the same review gate as everything else
-- before being published.

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, 6::smallint,
  'Getting Hands-On: Your Raspberry Pi and Electronics Kit',
  'Safely set up a Raspberry Pi, identify the parts in a typical electronics kit, and wire a first simple circuit using the breadboard and GPIO pins.',
  'A typical starter kit has a breadboard, jumper wires, resistors, LEDs, a button, and a simple sensor (often a photoresistor or a temperature/humidity sensor). GPIO stands for General Purpose Input/Output - these are the pins the Raspberry Pi uses to read a sensor or control a component, and they are exactly how the "sense, connect, act" idea from topic 1 becomes a real, physical thing instead of just an idea. The breadboard lets you build a circuit without soldering: rows and columns of holes are internally connected so components placed in the same row share a connection. A first real project - wiring an LED to a GPIO pin through a resistor and turning it on and off from a short script - is the simplest possible hands-on example of the whole Sense/Connect/Act loop.',
  'Always power off the Raspberry Pi before wiring or changing anything on the breadboard - making connections on a live board risks damaging a GPIO pin or the whole board. The Pi''s GPIO pins run at 3.3V logic, not 5V - never connect a GPIO pin directly to a higher-voltage sensor without a proper level shifter, since this can permanently damage the board.',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'iot'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

UPDATE public.pathway_deep_dives d
SET
  core_skills = ARRAY['Understanding what makes a device IoT: sense, connect, act', 'Knowing what common sensors can and cannot reliably measure', 'Choosing between simple rule-based logic, small on-device AI models, and large AI models', 'Designing automation rules that fail safely', 'Basic data privacy and security for connected devices', 'Safely setting up a Raspberry Pi and wiring a first real circuit'],
  curriculum_connection = 'NextVillage teaches this through a dedicated foundations course taught by an AI tutor, with real Raspberry Pi boards and electronics kits available for hands-on practice. There is no dedicated software practice tool for this pathway yet - the hardware itself, guided by the AI tutor, is the practice step for now.',
  status = 'ai_drafted'
FROM public.pathways p
WHERE d.pathway_id = p.id AND p.slug = 'iot';

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, 2::smallint, 'Build it with your kit',
  'Using your Raspberry Pi and electronics kit, wire a first real circuit and apply what you learned - ask the AI tutor to walk you through it step by step.',
  '/trades/iot', 'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'iot'
ON CONFLICT (pathway_id, step_number) DO NOTHING;

UPDATE public.pathways
SET curriculum_note = 'Foundations course plus real hands-on practice with Raspberry Pi boards and electronics kits (added 2026-11-30). No dedicated software practice tool yet.'
WHERE slug = 'iot';
