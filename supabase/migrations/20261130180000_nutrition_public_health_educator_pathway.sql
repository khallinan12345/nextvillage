-- Nutrition & Public Health Educator — foundations only, by design, like
-- IoT Technician originally was. No existing community-impact casebook tool
-- fits this pathway's actual job (community nutrition/prevention education,
-- not clinical triage — Community AI Health Worker's MUAC/malnutrition
-- screening is a different, clinical-adjacent role). Unlike a casebook
-- pathway, this one doesn't need a separate practice tool to be legitimate:
-- the foundations course's own AI-tutor coaching loop (the same pattern
-- Financial Literacy and AI Learning already use) IS the practice vehicle —
-- applying nutrition guidance happens inside the taught conversation itself,
-- not in a separate registered-client casebook.

UPDATE public.pathways
SET slug = 'nutrition-public-health-educator', curriculum_status = 'foundation_exists'
WHERE name = 'Nutrition & Public Health Educator';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Nutrition & Public Health Educator', 'Learn to teach practical nutrition and prevention habits using real, locally available food, and how to personalize advice responsibly.', 'Trade Skills', 'nutrition-public-health-educator', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'nutrition-public-health-educator'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What Makes a Meal Actually Nutritious',
   'Explain the basics of a balanced diet - energy, protein, vitamins and minerals - using real, locally available foods rather than imported examples.',
   'A nutrition educator''s advice only works if it is built from food people can actually get and afford. The core idea is balance across energy (staples like cassava, rice, yam), protein (beans, fish, eggs, groundnut), and the vitamins/minerals that come mostly from vegetables and fruit - a diet heavy in only one group, even if filling, leaves real gaps. Teaching with the specific foods a community already eats, not a generic "food pyramid," is what makes the advice usable.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Common Nutrition Myths and Checking AI Advice Against Real Evidence',
   'Identify common local nutrition myths and explain why AI-generated nutrition advice always needs checking against real evidence before being shared.',
   'Nutrition myths spread easily because they often contain a grain of truth taken out of context (a food being "bad" in excess becomes "bad" entirely; a food being good for one condition becomes a claimed cure for everything). AI tools can generate confident-sounding nutrition advice that is subtly wrong or outdated - a responsible educator checks claims against real, current evidence rather than repeating AI output unverified, and says so openly when unsure.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Recognizing Malnutrition and When to Refer',
   'Recognize the visible signs of malnutrition, and know that spotting a possible case means referring to a health worker, not diagnosing or treating it.',
   'Visible signs - a child far smaller or thinner than peers the same age, swelling in the feet or belly, very pale palms or eyes, slow recovery from common illness - are a nutrition educator''s cue to refer, not to diagnose. This is the same boundary a Community AI Health Worker holds with the MUAC tape and clinical signs: an educator''s role is prevention and awareness, and spotting a likely case is valuable, but confirming and treating it is a health worker''s job.',
   'Never attempt to diagnose or treat suspected malnutrition yourself - refer any suspected case to a health worker or the nearest clinic.',
   'ai_drafted'),
  (4::smallint,
   'Teaching Prevention Habits That Actually Stick',
   'Teach one small, realistic habit change at a time, rather than overwhelming a family with a long list of advice that gets ignored.',
   'A long list of changes delivered at once is rarely followed - people adopt one or two realistic changes, not ten. Picking the single highest-impact, most realistic change for a specific family''s actual situation (what they already cook, what they can afford, what they have time for) and building from there is what makes prevention education actually change behavior, rather than just being heard and forgotten.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Personalizing Nutrition Guidance Responsibly',
   'Tailor nutrition guidance to what is actually available and affordable for a specific family, and explain why pregnancy and early childhood needs are different from general advice.',
   'Generic nutrition advice fails when it assumes access to foods a family cannot afford or find locally - real personalization starts with what is actually available, not an ideal list. Pregnant women and children under five have real, different nutrient needs (iron, folate, and overall calorie needs rise in pregnancy; a young child''s small stomach means nutrient-dense food matters more than volume) - treating every audience with the same generic advice misses this.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'nutrition-public-health-educator'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A nutrition and public health educator spends the day teaching practical, locally grounded nutrition habits one realistic step at a time, checking advice against real evidence, and recognizing when a family needs to be referred to a health worker rather than taught further.',
  ARRAY['Explaining balanced nutrition using real, local foods', 'Checking nutrition claims (including AI-generated ones) against real evidence', 'Recognizing malnutrition signs and knowing when to refer', 'Teaching one realistic habit change at a time', 'Personalizing guidance to what is actually available, including for pregnancy and early childhood'],
  'NextVillage teaches this through a dedicated foundations course with an AI tutor - the taught conversation itself is where guidance gets applied and practiced, the same pattern Financial Literacy and AI Learning already use. There is no separate casebook tool for this pathway yet.',
  'Start with the foundations course',
  '/trades/nutrition-public-health-educator',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'nutrition-public-health-educator'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Nutrition & Public Health Educator foundations course: balanced nutrition with real local food, evidence-checking, malnutrition signs, habit change, and personalized guidance.', '/trades/nutrition-public-health-educator')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'nutrition-public-health-educator'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
