-- Designer — reuses the existing Entrepreneurship Consultant tool's
-- 'marketing-sales' consultation category (/community-impact/entrepreneurship)
-- for practice, the SAME category AI Marketing & Social Media Specialist
-- already reuses. That's intentional, not an oversight: foundations here
-- focus on visual design and AI image generation specifically, a genuinely
-- different skill from AI Marketing's audience/platform/copy strategy focus
-- - the same relationship Computer Repair Technician and Electronics Repair
-- Technician have to their shared practice tool. No new practice code
-- needed.

UPDATE public.pathways
SET slug = 'designer', curriculum_status = 'foundation_exists'
WHERE name = 'Designer';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Designer', 'Learn to turn a local business''s basic needs into clear, honest visual materials, using AI image tools well and pricing the work fairly.', 'Trade Skills', 'designer', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'designer'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What a Local Business Actually Needs From a Designer',
   'Identify the small set of visual materials - a logo, a flyer, a few social media posts - that covers most of what a local business actually needs, instead of over-designing.',
   'Most small businesses need just a handful of things done well: a simple, consistent logo or mark; a flyer or sign; a few social media post templates. Over-designing - too many formats, too much complexity - wastes a client''s time and money. Starting from what the business will actually use, not from what looks most impressive, is the first real design decision.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Using AI Image Generation Tools Well',
   'Use an AI image generation tool to create a usable draft, and know its real limits - text rendering, consistency across images, and originality.',
   'AI image tools are fast for drafts, mockups, and background concepts, but they struggle with text rendered inside the image (often garbled - adding real text afterward in a separate step usually works better), keeping the same character or logo looking consistent across multiple images, and sometimes generating something that resembles an existing copyrighted brand or character too closely. A designer directs and edits AI output - accepting the first result without checking it is not the job.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Designing for Trust: Honesty in Visual Marketing',
   'Explain why a design that makes a product or service look better than it really is damages a business long-term, and apply that standard to a design decision.',
   'A flyer that shows a product looking far nicer than what is actually delivered erodes trust quickly, especially in a small community where word travels fast. This matters even more with AI-generated images, which can make something look more polished or different than reality without the designer even intending it - checking a generated image against what is actually real and deliverable is part of the job, not an afterthought.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Basic Design Principles That Make Materials Actually Work',
   'Apply basic readability and hierarchy principles - contrast, size, spacing, consistency - so a design communicates clearly at a glance.',
   'The most important information - what is being sold, the price, how to contact the business - needs the strongest visual weight on the page; everything else supports it. Too many fonts or colors reduce readability rather than adding interest. Using the same colors and logo consistently across every material is what builds real recognition over time - a different look every time starts the business over from zero each time.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Building a Simple Portfolio and Pricing Your Work',
   'Put together a small portfolio of real work and set a fair, sustainable price for a design job.',
   'A portfolio of even three to five real pieces is far more convincing to a future client than claims about skill alone. Pricing should account for the designer''s own time, not just materials, and the price should be agreed with the client before starting - the same honesty-about-cost principle that applies to fair pricing in every other trade.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'designer'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A designer spends the day turning a local business''s basic needs into a few clear, honest visual materials - directing AI image tools, applying basic design principles, and pricing the work fairly.',
  ARRAY['Choosing the small set of materials a business actually needs', 'Directing AI image generation tools and knowing their limits', 'Keeping visual marketing honest about the real product or service', 'Applying basic readability and brand-consistency principles', 'Building a portfolio and pricing design work fairly'],
  'NextVillage teaches this through a dedicated foundations course, then real practice through the existing Entrepreneurship Consultant tool''s marketing & sales consultation category.',
  'Start with the foundations course',
  '/trades/designer',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'designer'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Designer foundations course: what a business actually needs, using AI image tools well, honest visual marketing, basic design principles, and pricing.', '/trades/designer'),
  (2::smallint, 'Practice with the Entrepreneurship Consultant', 'Help a real entrepreneur client with their marketing & sales needs, applying what you learned, in the Entrepreneurship Consultant tool.', '/community-impact/entrepreneurship')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'designer'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
