-- Nurse / Clinical Worker — foundations only, deliberately, same pattern as
-- Caregiver and Electrician. This is NOT the same pathway as Community AI
-- Health Worker (which already reuses the AI Healthcare Navigator tool for
-- real CHW-style triage practice with a specific issued kit) — this one is
-- the broader clinical/nursing-care role: vital signs, infection control,
-- medication safety, and patient dignity, aimed at a hospital/clinic
-- setting rather than community triage. No practice tool is built for it:
-- unsupervised "practice" at vital-signs monitoring or medication-safety
-- judgment on a real patient carries direct physical risk that this
-- platform should never simulate as a training exercise. The foundations
-- course instead builds real understanding and the honest case for
-- pursuing real supervised clinical training and nursing licensure, not a
-- substitute for either.

UPDATE public.pathways
SET slug = 'nurse-clinical-worker', curriculum_status = 'foundation_exists'
WHERE name = 'Nurse / Clinical Worker';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Nurse / Clinical Worker', 'Learn vital signs and recognizing a deteriorating patient, infection control, medication safety fundamentals, and patient dignity — and the real path to supervised clinical training and nursing licensure.', 'Trade Skills', 'nurse-clinical-worker', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'nurse-clinical-worker'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'The Nurse/Clinical Worker Role, and the Real Path to Licensure',
   'Explain what a nurse or clinical worker actually does day to day, and describe the real supervised training and licensing exam this foundation leads toward.',
   'Quality nursing care extends what a scarce number of doctors can reach, and it is real, steady, in-demand work almost everywhere. But becoming a licensed nurse or clinical worker requires a recognized nursing or clinical training program, supervised clinical hours with real patients, and a licensing exam - this course is a first step toward that path, building real understanding and work-readiness, not a replacement for either. Unlike a trade where a mistake mainly costs money, a clinical mistake can directly harm a patient - this is why the licensing and supervision requirement exists, and treating it as a shortcut to skip is itself a sign of not yet understanding the role.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Vital Signs and Recognizing a Deteriorating Patient',
   'Take and interpret the core vital signs, and recognize the early warning signs that a patient is deteriorating and needs urgent attention.',
   'The core vital signs - temperature, pulse, breathing rate, blood pressure, and oxygen level - are a patient''s baseline status, and a single reading matters less than a trend: a pulse or breathing rate that is climbing, or an oxygen level that is slowly dropping, often shows trouble before a patient looks obviously unwell. Early warning signs - confusion or a changed mental state, labored or rapid breathing, a weak or racing pulse, skin that is unusually pale, cool, or clammy - mean a patient needs an urgent reassessment, not a wait-and-see approach. Trusting a worried instinct about a patient who "doesn''t look right," even when the numbers still look borderline-acceptable, is a real and valuable clinical skill, not an overreaction.',
   'Never dismiss a patient''s own report that something feels wrong, or a vital sign trending in the wrong direction, just because a single reading is still in the "normal" range - report it and get a reassessment immediately.',
   'ai_drafted'),
  (3::smallint,
   'Infection Control and Hand Hygiene',
   'Apply correct hand hygiene and basic infection-control practices to protect both the patient and the clinical worker.',
   'Hand hygiene - before and after every single patient contact, not just when hands look visibly dirty - is the single most effective infection-control practice in any clinical setting, precisely because it is so easy to skip when busy. Personal protective equipment (gloves, mask, gown) is worn based on the actual risk of a specific task, not personal preference, and removed in the correct order to avoid contaminating oneself in the process. A contaminated needle or sharp object is handled with extreme care and disposed of immediately in the correct sharps container - never recapped by hand, never left on a surface "for a moment."',
   'Never recap a used needle by hand, and never skip hand hygiene between patients even when rushed - both are leading causes of preventable infection transmission, to the worker as well as the patient.',
   'ai_drafted'),
  (4::smallint,
   'Medication Safety Fundamentals: The Rights, Never a Substitute for Supervision',
   'Explain the core medication-safety checks (right patient, right drug, right dose, right route, right time) and why this foundation teaches them as awareness, not authorization to administer medication unsupervised.',
   'The core medication-safety checks - confirming the right patient, right drug, right dose, right route, and right time, every single time, even for a medication given a hundred times before - exist because a skipped check is how a preventable medication error happens. This foundation teaches these checks so a learner understands why they matter and can recognize when something is wrong, not as permission to give medication without a licensed supervisor directly responsible for that decision - administering medication is squarely inside the scope that requires real clinical training and supervision, not something this course authorizes.',
   'Never administer, adjust, or withhold a patient''s medication based on your own judgment alone - medication decisions always go through a licensed, supervising clinician, and this foundation does not authorize otherwise.',
   'ai_drafted'),
  (5::smallint,
   'Patient Dignity, Consent, and Knowing When to Escalate',
   'Respect a patient''s dignity and consent in every interaction, and recognize the situations that must be escalated to a supervising nurse or doctor immediately.',
   'A patient retains the right to understand what is being done to them and to consent to it whenever they are able, and explaining care in plain terms, not just performing it, is part of respecting that. Privacy matters in small, constant ways too - covering a patient appropriately, not discussing their case where others can overhear. Any sign of rapid deterioration, a medication question the worker is unsure about, or a situation genuinely beyond their training should be escalated to a supervising nurse or doctor immediately - escalating quickly is a sign of good clinical judgment, not a failure.',
   'Never wait to see if an uncertain or deteriorating situation resolves on its own - escalate to a supervising nurse or doctor immediately whenever something is beyond what you are trained and authorized to handle alone.',
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'nurse-clinical-worker'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A nurse or clinical worker spends the day taking and interpreting vital signs, watching closely for early signs that a patient is deteriorating, following strict infection-control and medication-safety practices, and treating every patient with dignity and consent.',
  ARRAY['Taking and interpreting vital signs, and recognizing deterioration early', 'Hand hygiene and infection control', 'Medication-safety awareness: the core checks, and the limits of this foundation''s scope', 'Patient dignity and consent in daily care', 'Knowing when to escalate to a supervising nurse or doctor'],
  'NextVillage teaches this through a dedicated foundations course. There is deliberately no hands-on practice tool for this pathway - unsupervised practice at vital-signs judgment or medication safety on a real patient carries direct physical risk; real supervised clinical training and nursing licensure are the actual next step after this foundation.',
  'Start with the foundations course',
  '/trades/nurse-clinical-worker',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'nurse-clinical-worker'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Nurse / Clinical Worker foundations course: vital signs and recognizing deterioration, infection control, medication-safety fundamentals, and patient dignity.', '/trades/nurse-clinical-worker')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'nurse-clinical-worker'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
