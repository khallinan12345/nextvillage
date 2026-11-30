-- Third pathway built on the generic trade-curriculum engine (after Computer
-- Repair Technician and Climate-Smart Farmer) — AI Marketing & Social Media
-- Specialist, picked for having the highest job-outlook rating (5/5) among
-- "future" pathways with the lowest safety-review burden (unlike
-- Electrician/Nurse/Community Health Worker, which carry real
-- physical/clinical liability and deserve more caution before AI-authored
-- content). No new React code needed at all — TradeFoundationsPage.tsx is
-- already generic, and practice reuses the EXISTING Entrepreneurship
-- Consultant tool's (/community-impact/entrepreneurship) "marketing-sales"
-- consultation category (WhatsApp Business, social media, word-of-mouth,
-- converting interest to sales) rather than a new domain.

UPDATE public.pathways
SET slug = 'ai-marketing-social-media', curriculum_status = 'foundation_exists'
WHERE name = 'AI Marketing & Social Media Specialist';

-- One real learning_modules row, same reason as every other trade pathway's:
-- the dashboard.user_id+learning_module_id unique constraint is what makes
-- progress-row dedup safe (a NULL module id would not dedupe).
INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'AI Marketing & Social Media Specialist', 'Learn to use AI tools to help a real business plan, write, and measure its social media and marketing.', 'Trade Skills', 'ai-marketing-social-media', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'ai-marketing-social-media'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What AI Marketing Tools Actually Do (and Don''t)',
   'Explain what an AI tool can generate for a business (draft captions, post ideas, a posting schedule) versus what still needs a real person''s judgment.',
   'AI tools are fast at drafting — a caption, a week of post ideas, an image description. They are not good at the things that actually sell: knowing this specific customer, knowing what is true about this specific product, and knowing when a joke lands and when it offends. The AI marketing specialist''s real job is to use the tool to save time on the draft, then apply judgment the tool does not have before anything goes out.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Knowing Your Audience and Picking the Right Platform',
   'Match a real business''s actual customers to the platform they actually use, instead of posting the same thing everywhere.',
   'A business selling to other young people in town needs a different platform and tone than one selling to older customers who mostly use WhatsApp to order. Before writing a single post, name who the customer actually is (age, how they shop, which app they already use) — WhatsApp Business for direct ordering and repeat customers, a public social feed for new-customer discovery. Posting the same thing everywhere without this step wastes effort on the wrong audience.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Writing Posts That Sound Real and Stay Honest',
   'Use an AI draft as a starting point, then edit it so it sounds like the actual business and never claims something untrue about the product.',
   'An AI-drafted caption is a first draft, not a final one — it does not know this business''s actual voice, and it does not know whether a claim ("fastest in town," "best price") is actually true. The specialist''s job is to cut anything the business cannot back up, and rewrite anything that sounds generic until it sounds like a real person talking about a real product. Overpromising costs a business its reputation the first time a customer notices the gap.',
   'Never let a post claim something about the product, price, or service that is not actually true — false claims damage the real business''s reputation and trust, not just the post.',
   'ai_drafted'),
  (4::smallint,
   'Building a Simple Content Calendar',
   'Plan a week of posts in advance, timed around a business''s actual slow and busy periods, instead of posting at random.',
   'Posting randomly means missing the moments that actually matter — a market day, a payday week, a local event the business''s customers care about. A simple calendar (even just a short list: day, topic, which platform) planned a week ahead means the business is never caught without something to post, and posts land when customers are actually paying attention and able to buy.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Reading Your Own Results',
   'Look at basic engagement numbers (views, likes, shares, messages) and explain what they actually show about what is working.',
   'Numbers only matter if you know what question they answer. A post with many views but no messages means it got attention but did not convert — the call-to-action or the offer needs work, not the reach. A post with few views but several direct messages might be reaching exactly the right small audience. The specialist''s job is reading these numbers honestly and adjusting the next week''s plan, not just reporting the numbers back unchanged.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'ai-marketing-social-media'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'An AI marketing specialist spends the day turning a real business''s situation into posts that actually fit it - drafting with AI tools, then editing for honesty and the business''s real voice, timing posts around market days and busy periods, and checking whether last week''s posts actually brought in messages or sales.',
  ARRAY['Knowing a business''s real audience and the right platform for them', 'Drafting with AI, then editing for honesty and voice', 'Planning a simple content calendar', 'Reading engagement numbers to see what is actually working'],
  'NextVillage teaches this through a dedicated foundations course, then real practice through the existing Entrepreneurship Consultant tool''s marketing & sales consultation category.',
  'Start with the foundations course',
  '/trades/ai-marketing-social-media',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'ai-marketing-social-media'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the AI Marketing & Social Media Specialist foundations course: what AI tools can and can''t do, knowing your audience, honest copywriting, content calendars, and reading results.', '/trades/ai-marketing-social-media'),
  (2::smallint, 'Practice with the Entrepreneurship Consultant', 'Register a real young entrepreneur and practice real marketing & sales consultations, applying what you learned, in the Entrepreneurship Consultant tool.', '/community-impact/entrepreneurship')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'ai-marketing-social-media'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
