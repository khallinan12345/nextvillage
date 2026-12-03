-- Electrician — foundations only, deliberately, same pattern as Caregiver
-- and Social Worker / Case Worker. This pathway is NOT given a casebook-
-- style practice tool, but for a different reason than those two: the real
-- risk here is physical (electrocution, fire), not data privacy. A learner
-- practicing "live" wiring work on a real customer's home, even supervised
-- by an AI tool, is not something this platform should ever simulate as a
-- hands-on exercise. The foundations course instead builds the underlying
-- theory, the de-energize-and-verify safety discipline, and an honest
-- sense of scope — building real job-readiness and the case for pursuing a
-- real apprenticeship and licensing exam, not a substitute for either.
-- "AI circuit-diagnostic tools in practice" from the pathway's own
-- description is taught as a tool a licensed electrician uses, not
-- something this course lets a learner use unsupervised on live wiring.

UPDATE public.pathways
SET slug = 'electrician', curriculum_status = 'foundation_exists'
WHERE name = 'Electrician';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Electrician', 'Learn the electrical theory, the de-energize-and-verify safety discipline, and the honest sense of scope a safe electrician needs — and the real apprenticeship and licensing path this foundation leads toward.', 'Trade Skills', 'electrician', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'electrician'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'Why Electrical Work Matters, and the Real Path to Doing It Legally',
   'Explain why safe wiring work is in high demand, and describe the real apprenticeship and licensing path this foundation leads toward.',
   'Reliable power access is a widespread regional need, and safe wiring work is real, steady, in-demand income almost anywhere. But in most places, legally connecting or altering a building''s wiring requires a recognized apprenticeship and a license or certification exam, plus permits and inspections for real jobs - this course is the first step toward that path, not a replacement for it. Treating licensing as a real legal requirement, not a formality to skip, is itself part of working safely: unlicensed work that goes wrong can start fires or cause injury years later, long after the person who did it is gone.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Basic Electrical Theory: Voltage, Current, Circuits, and Grounding',
   'Explain voltage, current, and a complete circuit in plain terms, and describe what grounding actually protects against.',
   'Voltage is the electrical "push," current is the actual flow, and a circuit only works as a complete loop - electricity has to have somewhere to go. A short circuit happens when current finds an unintended path with much less resistance, which is why it causes a sudden current spike (what trips a breaker). Grounding gives fault current a deliberate, safe path back, instead of through a person who touches a faulty appliance or fixture - it is not a formality, it is the specific thing standing between a wiring fault and someone getting shocked.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'The One Rule That Matters Most: De-Energize and Verify Before You Touch Anything',
   'Apply the de-energize-and-verify discipline to any wiring work, instead of trusting a switch position alone.',
   'Turning off a switch or breaker is a first step, never the last one - breakers get mislabeled, wires get swapped, and a "dead" circuit has to be confirmed, not assumed. The real discipline: switch off, isolate the circuit (lockout/tagout where others could re-energize it without knowing), then test with a proper voltage tester directly on the wires before touching anything - and test the tester itself on a known-live source first, so a dead battery doesn''t give a false "safe" reading. Insulated tools and basic PPE (insulated gloves, eye protection) are a backup to this discipline, never a substitute for it.',
   'Never treat a circuit as safe because a switch or breaker is off - always verify with a tester directly on the wires, and test the tester on a known-live source first. Skipping this step is the single most common cause of a preventable electrical injury.',
   'ai_drafted'),
  (4::smallint,
   'Diagnosing Common Household Electrical Problems',
   'Work through a structured, repeatable process for common faults: a tripped breaker, an overloaded circuit, and a loose or overheating connection.',
   'A breaker that trips repeatedly is protecting the circuit from a real problem, not malfunctioning - find the cause (too many devices on one circuit, a short, a failing appliance) rather than just resetting it and hoping. A loose connection creates resistance, and resistance under current creates heat - a warm outlet or switch plate, a burning smell, or a discolored outlet are all signs of a real fire risk forming, not a minor issue to ignore. A GFCI or RCD outlet exists specifically for areas near water (kitchens, bathrooms, outdoors) because water dramatically increases shock risk - testing that it trips correctly is a real safety check, not a formality.',
   'Treat a warm outlet or switch plate, a burning smell, or a breaker that keeps tripping as an active fire-risk warning sign - stop and investigate the cause immediately rather than resetting and continuing to use the circuit.',
   'ai_drafted'),
  (5::smallint,
   'Knowing Your Limits: When to Call a Licensed Electrician',
   'Recognize the kinds of work that are beyond this foundation''s scope and require a licensed electrician, and communicate that honestly to a customer.',
   'This foundation builds real understanding, not a license - main panel work, any new connection to the utility''s power line, and anything in a commercial building with different code requirements are beyond what this course prepares someone to do alone, and saying so honestly protects both the customer and the learner. Telling a customer their wiring has a real safety problem beyond small-scope help, and that it needs a licensed electrician, is not a failure - it is exactly the judgment that makes someone trustworthy enough to eventually become one.',
   'Never attempt work beyond what you are actually trained and licensed for - main panel work, a new utility connection, or any job where you are unsure of the correct safe procedure needs a licensed electrician, not a best guess.',
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'electrician'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An electrician spends the day diagnosing wiring problems using real electrical theory, always de-energizing and verifying a circuit before touching it, and knowing exactly which jobs are within their scope and which need a licensed specialist.',
  ARRAY['Core electrical theory: voltage, current, circuits, and grounding', 'The de-energize-and-verify discipline, every time, no exceptions', 'Diagnosing common household faults: tripped breakers, overloads, loose connections', 'Recognizing early fire-risk warning signs', 'Knowing your scope, and the real path to a license'],
  'NextVillage teaches this through a dedicated foundations course. There is deliberately no hands-on practice tool for this pathway - live wiring work carries real physical risk (shock, fire) that should never be simulated as an unsupervised training exercise; a real apprenticeship under a licensed electrician is the actual next step after this foundation.',
  'Start with the foundations course',
  '/trades/electrician',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'electrician'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Electrician foundations course: electrical theory, the de-energize-and-verify safety discipline, diagnosing common household faults, and knowing your scope.', '/trades/electrician')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'electrician'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
