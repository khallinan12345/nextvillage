-- Second pathway built on the generic trade-curriculum engine (after
-- Computer Repair Technician) — Climate-Smart Farmer, picked for having the
-- highest job-outlook rating (5/5) among "future" pathways with the lowest
-- safety-review burden (unlike Electrician/Nurse/Community Health Worker,
-- which carry real physical/clinical liability and deserve more caution
-- before AI-authored content). No new React code needed at all —
-- TradeFoundationsPage.tsx is already generic, and practice reuses the
-- EXISTING Agriculture Consultant tool (/community-impact/agriculture)
-- rather than a new domain, since climate-adaptation practice overlaps
-- directly with its soil-water and crop-disease consultation categories.

UPDATE public.pathways
SET slug = 'climate-smart-farming', curriculum_status = 'foundation_exists'
WHERE name = 'Climate-Smart Farmer';

-- One real learning_modules row, same reason as Computer Repair's: the
-- dashboard.user_id+learning_module_id unique constraint is what makes
-- progress-row dedup safe (a NULL module id would not dedupe).
INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Climate-Smart Farmer', 'Learn to farm through a changing climate — conserving water, choosing resilient crops, and protecting the soil.', 'Trade Skills', 'climate-smart-farming', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'climate-smart-farming'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'Understanding the Climate Risk on Your Own Land',
   'Name the specific climate risks a given piece of land faces, and why planning around them matters more every season.',
   'The two risks that matter most in this region are flooding (heavy rain, April to November, water standing on fields) and unpredictable rainfall timing (rain arriving later, or stopping earlier, than the planting calendar expects). A climate-smart farmer starts by naming which of these a specific plot actually faces — low-lying land near a creek faces flooding risk; higher, well-drained land is more exposed to dry spells between rains. Naming the real risk first is what makes every later choice (which crop, which technique) actually fit the land, instead of copying a generic plan.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Saving and Managing Water',
   'Apply at least one real water-conservation technique appropriate to the land''s actual risk (too much water, or too little).',
   'For flood-prone, low-lying land: raised beds (30-50cm high) and drainage channels keep roots from sitting in standing water, which suffocates most crops within 24-48 hours. For land that dries out between rains: mulching (a layer of dry grass or crop residue over the soil) cuts water loss dramatically and is nearly free. Both techniques are about working WITH the land''s real water pattern, not fighting it.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Choosing Crops and Varieties That Can Take the Stress',
   'Explain why growing more than one crop, and choosing resilient varieties, protects a farmer against a single bad season.',
   'Relying on one crop means one bad season (a flood, a drought, a disease outbreak) can wipe out a whole year''s income. Growing a mix (for example cassava plus a vegetable plus a legume) spreads that risk. Where available, resistant varieties matter too — for example disease-resistant cassava varieties (the TMS series) that hold up better than ordinary local cuttings. The underlying principle — do not put all the risk in one basket — applies even where the exact resistant variety is not locally available yet.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Building and Protecting Healthy Soil',
   'Describe how healthy soil helps with BOTH too much water and too little, and name one practical way to build it.',
   'Soil full of organic matter (compost, crop residue worked back in, cover crops) holds water better in a dry spell AND drains better in a wet one — healthy soil helps with both of the opposite risks named in topic 1. Composting kitchen and crop waste, rather than burning or discarding it, is a free, practical way to build this over time. Avoiding leaving soil bare (always have something growing or covering it) protects against erosion, which gets worse as rainfall becomes less predictable.',
   'Basic hygiene when handling compost and manure: wash hands well afterward, and keep it away from drinking water sources.',
   'ai_drafted'),
  (5::smallint,
   'Planning the Season Around a Changing Climate',
   'Build a simple, realistic season plan that adjusts for a less predictable climate, including a backup if the main plan fails.',
   'A climate-smart season plan names: when to plant based on recent real rainfall patterns (not just the old calendar), which risk from topic 1 this plot actually faces, and what the backup plan is if that risk hits anyway (a second, different crop; a stored reserve; another source of income for that season). This ties directly into the broader financial resilience a farmer needs — see the Financial Literacy module for the money-planning side of this same idea.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'climate-smart-farming'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A climate-smart farmer spends the day working with the land''s real conditions instead of against them - building raised beds or mulching depending on whether the risk is flooding or drought, keeping a mix of crops instead of betting on one, and adjusting the season''s plan as rainfall patterns shift.',
  ARRAY['Reading the specific climate risk a piece of land faces', 'Water conservation techniques for both flooding and drought', 'Crop diversification to spread risk', 'Building healthy, resilient soil over time'],
  'NextVillage teaches this through a dedicated foundations course, then real practice through the existing Agriculture Consultant tool''s soil & water and crop disease categories.',
  'Start with the foundations course',
  '/trades/climate-smart-farming',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'climate-smart-farming'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Climate-Smart Farmer foundations course: reading your land''s real climate risk, water conservation, resilient crops, and season planning.', '/trades/climate-smart-farming'),
  (2::smallint, 'Practice with the Agriculture Consultant', 'Register a real farmer and practice real soil & water and crop-disease consultations, applying what you learned, in the Agriculture Consultant tool.', '/community-impact/agriculture'),
  (3::smallint, 'Ground it in real numbers', 'Work through the Financial Literacy module so your season planning includes a real backup plan, not just a farming one.', '/learning/financial-literacy')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'climate-smart-farming'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
