-- Fourth pathway built on the generic trade-curriculum engine (after Computer
-- Repair Technician, Climate-Smart Farmer, and AI Marketing & Social Media
-- Specialist) — Animal Health Worker. No new React code needed at all:
-- TradeFoundationsPage.tsx is already generic, and practice reuses the
-- EXISTING Animal Husbandry Advisor tool (/community-impact/animal-husbandry)
-- as-is — its whole intake/diagnosis engine across poultry, goats/sheep,
-- cattle, and pigs is already disease-screening focused (symptom triage,
-- emergency/reportable-disease escalation), not generic feeding/breeding
-- practice, so there is nothing to carve out or adjust. Its dashboard is
-- already titled "Animal Health Advisor" — an even tighter name match than
-- Climate-Smart Farmer's reuse of the Agriculture Consultant.
--
-- Picked next among "future" pathways for having a clean, zero-new-code
-- practice fit and no physical/clinical liability on the human side (unlike
-- Electrician, Nurse/Clinical Worker, and Community Health Worker, which
-- carry real human-safety stakes and deserve more caution before AI-authored
-- content). The existing tool's own disclaimer already covers the real
-- safety-sensitive part of this domain (never prescribe drug doses; escalate
-- reportable diseases to a veterinary authority) — the new foundations course
-- reinforces that same boundary rather than introducing it.

UPDATE public.pathways
SET slug = 'animal-health', curriculum_status = 'foundation_exists'
WHERE name = 'Animal Health Worker';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Animal Health Worker', 'Learn to recognize livestock disease early, prevent outbreaks, and know when a case needs a veterinary authority instead of home treatment.', 'Trade Skills', 'animal-health', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'animal-health'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'Recognizing the Early Signs of Livestock Disease',
   'Name the common early warning signs across poultry, goats/sheep, cattle, and pigs that mean a health problem needs attention.',
   'Across every species, the same categories of change matter: appetite and behavior (eating less, isolating from the group, unusual aggression or dullness), discharge (from the eyes, nose, or mouth), movement (lameness, stumbling, reluctance to stand), breathing (coughing, labored breaths), and droppings (diarrhea, blood, unusual color or smell). Catching these early, before an animal is visibly very sick, is what separates a manageable case from an outbreak — this is the same screening a real case intake runs through for every species.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Preventing Disease Before It Starts',
   'Explain the basic biosecurity practices — quarantine, clean housing, vaccination and deworming — that stop outbreaks before they happen.',
   'Most serious livestock disease outbreaks trace back to a missed biosecurity step: a new animal added to the group without a quarantine period, visitors or vehicles moving between farms without cleaning, overcrowded or dirty housing, or a missed vaccination/deworming round. None of this requires expensive equipment — it is almost entirely about consistent habits. A new animal should be kept separate and watched for at least two weeks before joining the main group.',
   'Some livestock diseases are zoonotic (can pass to humans) — always wash hands well after handling any sick animal, and more carefully after handling one with unexplained symptoms.',
   'ai_drafted'),
  (3::smallint,
   'Everyday Nutrition and Welfare',
   'Describe the basic nutrition and welfare needs for each species, and explain why poor nutrition makes disease more likely, not just slower growth.',
   'Poor feed and limited water access do not just slow growth — they weaken an animal''s ability to fight off disease at all, which is why nutrition is a disease-prevention topic, not a separate one. Overcrowding is the same: it raises stress and makes it easier for disease to spread animal-to-animal. Clean water access and species-appropriate feed are the baseline every other preventive step builds on.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'When to Escalate: Reportable Diseases and Emergencies',
   'Identify the situations that require immediate reporting to a veterinary authority instead of home treatment or advice.',
   'Certain diseases (African Swine Fever, Highly Pathogenic Avian Influenza, Foot-and-Mouth Disease, Peste des Petits Ruminants, Contagious Bovine Pleuropneumonia) are reportable — they spread fast, can devastate a community''s livestock, and require an official response, not home treatment. The correct action when one is suspected is always the same: stop all animal movement, isolate the sick animals, and contact the nearest veterinary authority immediately. Never sell or slaughter a sick animal while a reportable disease is suspected — it only spreads the risk further into the community.',
   'Never prescribe or suggest a specific drug or dose — that is a veterinary authority''s call, not an animal health worker''s. When a reportable disease is suspected, escalate immediately rather than attempting any treatment.',
   'ai_drafted'),
  (5::smallint,
   'Talking With the Farmer: Trust, Records, and Follow-Up',
   'Conduct a calm, structured conversation with a worried animal owner, and keep accurate records that make follow-up possible.',
   'A farmer bringing a sick animal is often worried about losing an income source, not just the animal itself. A structured, calm intake — what changed, when it started, how many animals are affected — builds trust and gets better information than an unstructured conversation. Accurate records (what was seen, what was advised, what happened after) are what make a real follow-up possible, and what let an animal health worker build a genuine case history with a farmer over time.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'animal-health'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An animal health worker spends the day watching for the early signs of illness across a farmer''s livestock, applying biosecurity and prevention steps before disease can spread, and knowing exactly when a case needs to go straight to a veterinary authority instead of being treated at home.',
  ARRAY['Recognizing early signs of livestock disease across species', 'Biosecurity and prevention: vaccination, deworming, and clean housing', 'Everyday nutrition and welfare that reduces disease risk', 'Knowing when to escalate a reportable disease or emergency', 'Structured intake and follow-up record-keeping with a farmer'],
  'NextVillage teaches this through a dedicated foundations course, then real practice through the existing Animal Health Advisor tool — the same disease-screening casebook already used for real poultry, goat/sheep, cattle, and pig cases.',
  'Start with the foundations course',
  '/trades/animal-health',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'animal-health'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Animal Health Worker foundations course: recognizing disease early, prevention, nutrition and welfare, and knowing when to escalate.', '/trades/animal-health'),
  (2::smallint, 'Practice with the Animal Health Advisor', 'Register a real farmer and practice real livestock disease screening and triage, applying what you learned, in the Animal Health Advisor tool.', '/community-impact/animal-husbandry')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'animal-health'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
