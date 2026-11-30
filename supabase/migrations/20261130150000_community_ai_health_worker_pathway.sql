-- Community AI Health Worker — renamed from the seeded "Community Health
-- Worker" pathway, per Kevin's direct naming instruction. Unlike every other
-- pathway this session, this one's practice tool is NOT a simple reuse of a
-- casebook category: it's a mature, already-deployed clinical
-- decision-support tool (HealthcareNavigatorPage.tsx, /community-impact/
-- healthcare) built around a REAL, already-issued kit (Solomon Matthias
-- Solomon's kit, vAI / Davidson AI Innovation Centre, Oloibiri) — a BP
-- monitor, pulse oximeter, an EKG-capable stethoscope, a glucometer, MUAC
-- tape, malaria/typhoid RDTs, and a specific, protocol-bound medicine set
-- (Artemether-Lumefantrine, ORS+Zinc, Paracetamol/Ibuprofen, Amoxicillin,
-- etc. — confirmed by reading the tool's own KIT_CONTEXT). The tool already
-- has its own certification page too.
--
-- Note on the kit: Kevin's own framing mentioned aspirin, but the real,
-- already-deployed kit this tool is built around uses paracetamol and
-- ibuprofen instead, explicitly avoiding aspirin in children (Reye's
-- syndrome risk) — the foundations content below follows the tool's own
-- established protocol rather than the aspirin example.
--
-- Given the real stakes here (human patients, real diagnostics, real
-- medicine), this pathway gets more care than any other this session: the
-- tool's own framing (assess/triage/refer, never diagnose/prescribe,
-- decisions stay with a supervising health worker) is reinforced directly
-- and repeatedly in the foundations content and safety_notes, not just
-- assumed. Set to `live` (not `foundation_exists`) since a complete,
-- real module + certification already exists — this migration only adds
-- the foundations course and wires it in, the same pattern used for AI
-- Agent Engineer.

UPDATE public.pathways
SET name = 'Community AI Health Worker', slug = 'community-ai-health-worker', curriculum_status = 'live'
WHERE name = 'Community Health Worker' AND cluster_key = 'health';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Community AI Health Worker', 'Learn to use a real diagnostic kit and an AI decision-support tool to assess patients, triage urgency, follow strict treatment protocols, and know when to refer.', 'Trade Skills', 'community-ai-health-worker', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'community-ai-health-worker'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'The Role of a Community AI Health Worker: Assess, Triage, Refer',
   'Explain the Community AI Health Worker''s role - structured assessment, triage, and referral - and why the final decision always stays with a supervising health worker, never the worker or the AI tool alone.',
   'In places where a doctor may be hours away, a Community AI Health Worker is often the first point of contact for malaria, typhoid, pneumonia, cholera, and malnutrition. The AI Navigator tool gives decision SUPPORT - a structured assessment and a triage classification - it does not diagnose or prescribe, and it says so directly. The human worker and their supervisor always make the real call, especially for anything the tool classifies as urgent or uncertain.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Using the Kit''s Instruments Correctly',
   'Correctly use the kit''s durable instruments - thermometer, BP monitor, pulse oximeter, stethoscope, glucometer, MUAC tape - and know which patients each one is for.',
   'The infrared thermometer is used for every patient. The BP monitor is for adults, the elderly, pregnant patients, or anyone with headache or dizziness. The pulse oximeter is for cough or breathing difficulty - a reading at or below 90% oxygen saturation is severe and urgent on its own. The stethoscope is for chest sounds on any respiratory or cardiac concern - listening for wheeze, crackles, reduced breath sounds, or a murmur. The glucometer is for suspected or known diabetes. The MUAC tape measures mid-upper arm circumference in every child aged 6-59 months and every pregnant woman, to screen for malnutrition.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Running the Right Diagnostic Test',
   'Decide which rapid test - malaria, typhoid, urine, pregnancy - fits the presenting symptoms, and read the result correctly.',
   'Fever is treated as malaria until a rapid test proves otherwise - testing before treating is what prevents overtreatment and drug resistance. A positive malaria test means treatment; a negative test with ongoing high fever and danger signs still needs discussion with a supervisor, not automatic dismissal. A typhoid test is used when fever, headache, and abdominal pain are present alongside a negative malaria test. Every rapid test has a correct reading window - a malaria test read too early or after its window has passed can give a misleading result.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Recognizing Danger Signs and the RED/YELLOW/GREEN System',
   'Apply the RED/YELLOW/GREEN triage classification using real measurements, and explain why a single danger sign overrides everything else that looks fine.',
   'Severe dehydration (lethargic, unable to drink, very sunken eyes), an oxygen level at or below 90%, severe malnutrition on the MUAC tape, or a very high blood pressure reading are each, on their own, enough to classify a case RED - regardless of how the rest of the assessment looks. When a case sits between two levels, the rule is always to classify at the more urgent level, never the calmer one.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'The Medicine Kit: A Narrow, Protocol-Bound Role',
   'Explain why every treatment given from the kit follows a strict, verified protocol - a confirmed test result, the correct weight-based dose, and checked contraindications - never personal judgement.',
   'Antimalarial treatment is only given after a positive malaria test, dosed exactly by weight for a child, with the full course completed. Diarrhoea in a child is treated with ORS and zinc together, not one without the other. Paracetamol and ibuprofen are the kit''s pain/fever medicines - not aspirin, which is avoided in children because of a rare but serious risk. Ibuprofen itself is avoided in pregnancy, in dehydration, and under 6 months old. Even a genuine medicine needs its packaging checked - counterfeit versions of real antimalarial brands have circulated, so verifying the real brand before giving it is part of the protocol, not an extra step.',
   'Never give any treatment without following the exact protocol: confirm the diagnosis with the right test first, calculate the dose by weight or age exactly as specified, and check every contraindication. When any doubt exists about whether a treatment is appropriate, do not give it - escalate to the supervising health worker first.',
   'ai_drafted'),
  (6::smallint,
   'Writing a Clear Referral and Knowing When to Escalate',
   'Write a complete, useful referral note, and identify the situations that must go straight to a supervising health worker rather than being handled alone.',
   'A good referral note includes the patient''s name, age, and sex; vital signs with the time they were taken; the main complaint and how long it has lasted; key findings including any danger signs; an assessment (not a diagnosis); any treatment already given; and the worker''s own name, contact, date, and time. Every RED classification, and every case that feels uncertain even without a clear danger sign, should be escalated immediately - saying "I''m not sure, let me check" is the correct answer, not a failure.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'community-ai-health-worker'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A Community AI Health Worker spends the day using a real diagnostic kit and an AI decision-support tool to assess patients, run the right rapid test, classify urgency with the RED/YELLOW/GREEN system, treat only what a strict protocol allows, and refer anything serious to a supervising health worker.',
  ARRAY['Using the kit''s instruments correctly (thermometer, BP monitor, pulse oximeter, stethoscope, glucometer, MUAC tape)', 'Choosing and interpreting the right rapid test (malaria, typhoid, urine, pregnancy)', 'Recognizing danger signs and applying RED/YELLOW/GREEN triage', 'Following strict treatment protocols for the kit''s basic medicines', 'Writing a complete referral and knowing when to escalate'],
  'NextVillage teaches this through a dedicated foundations course, then real practice through the existing AI Healthcare Navigator tool - a mature clinical decision-support tool already built around this exact kit and protocol, with its own certification.',
  'Start with the foundations course',
  '/trades/community-ai-health-worker',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'community-ai-health-worker'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Community AI Health Worker foundations course: the worker''s role, the kit''s instruments and tests, RED/YELLOW/GREEN triage, treatment protocols, and referral.', '/trades/community-ai-health-worker'),
  (2::smallint, 'Practice with the AI Healthcare Navigator', 'Run real structured assessments, use the kit''s diagnostic tests, and get an AI-assisted RED/YELLOW/GREEN triage classification, applying what you learned.', '/community-impact/healthcare'),
  (3::smallint, 'Certify what you learned', 'Prove what you learned through the AI Healthcare Navigator certification.', '/community-impact/healthcare/certification')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'community-ai-health-worker'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
