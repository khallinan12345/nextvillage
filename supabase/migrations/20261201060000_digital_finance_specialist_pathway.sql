-- Digital Finance Specialist: a new tech-adjacent finance pathway, built on
-- a genuinely non-duplicate gap confirmed by reviewing Financial Literacy's
-- existing "Digital Money Safety" area first -- that area is purely
-- personal-safety focused (protect your PIN, spot scams). Nothing on this
-- platform teaches the professional/technical side: how digital payment
-- systems actually move money, reconciling records against transactions,
-- or comparing providers for a business or group. This closes that gap by
-- adding a new area to the existing Financial Literacy AI coach (same
-- infrastructure, zero new tool) plus a dedicated foundations course and
-- pathway, explicitly tying into the two currently-thin finance pathways
-- (Savings-Group/Microfinance Organizer, Cooperative/Credit Union Manager)
-- that only point at generic Financial Literacy today.

-- 1. New certification assessment for the new "Digital Finance &
-- Transactions" area added to src/lib/financialLiteracy.ts. assessment_name
-- must match that area's subCategory exactly.
INSERT INTO public.certification_assessments
  (certification_name, assessment_name, description, certification_prompt,
   certification_level0_metric, certification_level1_metric, certification_level2_metric, certification_level3_metric,
   assessment_order)
SELECT 'Financial Literacy', 'Digital Finance & Transactions',
  'Reconcile digital-payment records against real transactions and choose the right payment method for a situation.',
  'Given a realistic set of mobile-money or bank-transfer records in the learner''s currency (including at least one fee, one delayed settlement, and one discrepancy), the learner reconciles the records against claimed sales, identifies and explains the discrepancy, and recommends which payment method the business or group should use going forward, with reasons tied to fees, speed, and reach.',
  'Cannot reconcile the records or say whether they match; picks a payment method without comparing it to alternatives.',
  'Partially reconciles but misses the discrepancy or its cause; compares methods only superficially.',
  'Correctly reconciles the records, identifies and explains the discrepancy (fee, timing, or error), and recommends a payment method with clear fee/speed/reach reasoning.',
  'Explains exactly how the discrepancy happened and how to prevent it going forward, and weighs provider reliability and outage risk alongside fees and speed.',
  40
WHERE NOT EXISTS (
  SELECT 1 FROM public.certification_assessments WHERE certification_name = 'Financial Literacy' AND assessment_name = 'Digital Finance & Transactions'
);

-- 2. Starter practice modules for the new area (same pattern as the other
-- Financial Literacy areas' starter modules).
INSERT INTO public.learning_modules
  (learning_module_id, title, description, category, sub_category, ai_facilitator_instructions,
   ai_assessment_instructions, metrics_for_success, outcomes, public, grade_level,
   learning_or_certification, application, organization_id, created_at, updated_at)
SELECT gen_random_uuid(), t.title, t.description, 'Financial Literacy', t.sub_category, t.guidance,
       'Score the Financial Literacy criteria 0-3 from the conversation; check the learner''s calculations.',
       'Proficient (2) or higher on both criteria for this area.',
       t.description, 1, 3, 'learning', 0, NULL, now(), now()
FROM (VALUES
  ('Reconciling a Week of Mobile-Money Sales', 'Digital Finance & Transactions',
   'A trader''s mobile-money statement doesn''t match their sales book for the week -- find out why and fix the records.',
   'Include at least one legitimate fee deduction and one genuinely missing or delayed transaction. Push the learner to find both, not just total what is there.'),
  ('Choosing a Payment Method for a New Delivery Business', 'Digital Finance & Transactions',
   'A small delivery business wants to start taking digital payments from customers on different mobile networks -- help them choose.',
   'Include at least two realistic provider options with different fees, settlement speed, and network reach. Make interoperability -- whether the customer''s provider can even pay the business''s chosen one -- part of the decision.')
) AS t(title, sub_category, description, guidance)
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Financial Literacy' AND sub_category = t.sub_category AND title = t.title
);

-- 3. New pathway: Digital Finance Specialist.
INSERT INTO public.pathways (cluster_key, cluster_label, name, community_impact, ai_integration, curriculum_status, curriculum_note)
SELECT 'finance', 'Finance & Livelihoods', 'Digital Finance Specialist',
  'Helps a business or savings group manage digital payments reliably -- reconciling records, choosing the right payment provider, and avoiding costly fee or discrepancy surprises.',
  'Practices with AI-coached, real-currency reconciliation and provider-comparison scenarios.',
  'foundation_exists',
  'Dedicated foundations course on how digital payment systems work, plus real reconciliation and provider-comparison practice in the Financial Literacy coach''s Digital Finance & Transactions area.'
WHERE NOT EXISTS (
  SELECT 1 FROM public.pathways WHERE cluster_key = 'finance' AND name = 'Digital Finance Specialist'
);

UPDATE public.pathways SET slug = 'digital-finance-specialist'
WHERE name = 'Digital Finance Specialist' AND slug IS NULL;

INSERT INTO public.pathway_demand_ratings (pathway_id, reach, outlook_score, rationale)
SELECT p.id, 'global', 4, 'Strong, growing demand as mobile money and digital payments expand across underserved markets; accessible without deep technical prerequisites.'
FROM public.pathways p
WHERE p.name = 'Digital Finance Specialist'
AND NOT EXISTS (SELECT 1 FROM public.pathway_demand_ratings r WHERE r.pathway_id = p.id);

-- 4. Foundations topics via the generic trade-curriculum engine.
INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'How Digital Money Actually Moves',
   'Explain, at a working level, how mobile money and bank transfers move and settle money between people and businesses, including what "interoperability" means in practice.',
   'A mobile-money transfer is not instant in the way it feels -- there is an agent, a float balance, and a settlement step behind it. Interoperability is why a payment from one network sometimes fails to reach a customer on a different one. This is the mechanics layer the rest of the pathway assumes.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Transaction Fees, Float, and Who Pays For What',
   'Identify where fees actually come from in a digital transaction (agent commission, provider fee, foreign-exchange spread) and understand what "float" means for an agent or business.',
   'A "free" transfer is rarely actually free -- someone absorbs the cost somewhere. Walk through a real fee breakdown on a typical transaction and discuss why an agent needs enough float (cash and e-float both) to serve customers at all.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Reconciliation: Making the Records Match the Money',
   'Understand reconciliation as a discipline: regularly checking that recorded sales or transfers match what actually arrived, and catching discrepancies early.',
   'This is the core practiced skill in this pathway. A discrepancy caught the same day is a quick fix; the same discrepancy found a month later, buried under hundreds of other transactions, can be a real loss. Set up the habit before the learner practices it for real.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Choosing the Right Payment Method for the Situation',
   'Compare mobile money, bank transfer, and cash for a specific real situation on fee, speed, and reach, and justify a recommendation.',
   'There is no single "best" payment method -- the right choice depends on who is paying, how fast they need it, and what the other side can actually receive. Walk through a comparison table for one realistic scenario before the learner builds their own.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Serving a Savings Group or Cooperative''s Digital Needs',
   'Apply reconciliation and provider-comparison skills to a group''s shared funds, not just one person''s or business''s money -- where transparency to the whole group matters as much as accuracy.',
   'A savings group or cooperative has a harder version of this problem: every member needs to trust the records, not just one owner. Connect this directly to the Savings-Group/Microfinance Organizer and Cooperative/Credit Union Manager pathways, which currently have no dedicated module beyond general Financial Literacy.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes)
JOIN public.pathways p ON p.slug = 'digital-finance-specialist'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

-- 5. Deep-dive and plan steps.
INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A digital finance specialist spends the day making sure a business or group''s digital payments actually add up -- reconciling mobile-money and bank-transfer records against real sales, comparing payment providers for cost and reliability, and helping people trust that the records reflect the real money.',
  ARRAY['Understanding how mobile money and bank transfers move and settle', 'Reconciling digital-payment records against real transactions', 'Comparing payment providers on fees, speed, and reach', 'Supporting a savings group or cooperative''s digital record-keeping', 'Explaining a payment-method recommendation with real numbers'],
  'NextVillage teaches this through a dedicated foundations course on how digital payment systems work, plus real reconciliation and provider-comparison practice in the Financial Literacy coach''s Digital Finance & Transactions area.',
  'Start with the foundations course',
  '/trades/digital-finance-specialist',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'digital-finance-specialist'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Build real AI-tool fluency', 'Work through the AI Ready Skills module.', '/learning/skills'),
  (2::smallint, 'Learn how digital payment systems actually work', 'Work through the Digital Finance Specialist foundations course: how mobile money and bank transfers move, fees and float, reconciliation, and provider choice.', '/trades/digital-finance-specialist'),
  (3::smallint, 'Practice reconciling real transactions', 'Work through the Digital Finance & Transactions area in the Financial Literacy coach -- reconcile a real mobile-money statement and compare payment providers for a real situation.', '/learning/financial-literacy'),
  (4::smallint, 'Earn your certification', 'Show what you have learned and earn the Financial Literacy certification, including the Digital Finance & Transactions assessment.', '/certifications/financial-literacy'),
  (5::smallint, 'Practice explaining a recommendation to someone', 'Practice explaining a reconciliation finding or a payment-method recommendation in plain language in Together Learning.', '/playground/together')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'digital-finance-specialist'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
