-- Digital Media Specialist — renames and broadens the existing "AI
-- Marketing & Social Media Specialist" pathway (per Kevin's direct
-- instruction), reflecting the real work Divinegift Morris does:
-- understanding the tech/program being represented, understanding the
-- audience, developing distinctive interactive visuals, and evaluating
-- real impact. The existing pathway's audience/calendar/results topics
-- already fit; topics 1 and 3 are broadened/replaced to add genuine
-- understanding of what's being highlighted and real interactive-visual
-- craft, not just honest copywriting.
--
-- Real practice tools already exist for both halves of this role: the
-- Entrepreneurship Consultant tool's marketing & sales category (kept
-- from the original pathway) for audience/calendar/results practice,
-- and the existing AI Video Studio / AI Image Creation tools (already
-- in Creative AI Skills) for the interactive-visuals half — no new tool
-- needed, since both are genuinely available.

UPDATE public.pathways
SET name = 'Digital Media Specialist',
    slug = 'digital-media-specialist',
    community_impact = 'Helps real businesses and local programs reach their audience and tell their story well, with distinctive, honest visuals.',
    ai_integration = 'Uses AI copywriting, image, video, and social-analytics tools in both training and practice.',
    curriculum_note = 'Renamed/broadened from AI Marketing & Social Media Specialist (2026-12-03) to cover interactive-visual development and understanding the tech being highlighted, alongside the existing audience/calendar/results content.'
WHERE slug = 'ai-marketing-social-media';

UPDATE public.learning_modules
SET title = 'Digital Media Specialist',
    description = 'Learn to understand the tech or program you are representing, know your real audience, develop distinctive interactive visuals, plan a content calendar, and evaluate real impact.',
    sub_category = 'digital-media-specialist'
WHERE category = 'Trade Skills' AND sub_category = 'ai-marketing-social-media';

UPDATE public.trade_curriculum_topics t
SET title = v.title, learning_objective = v.learning_objective, teaching_notes = v.teaching_notes, safety_notes = v.safety_notes
FROM (VALUES
  (1::smallint,
   'Understanding the Tech You''re Highlighting (and What AI Tools Can''t Do For You)',
   'Build a real, accurate understanding of the technology, program, or product being represented before creating any content about it, and explain what an AI tool can draft versus what still needs a person''s judgment.',
   'Content about something you don''t actually understand reads as hollow, and worse, risks misrepresenting it - before writing a caption or planning a visual, a digital media specialist first genuinely learns how the tech or program actually works, what it actually does, and what real people say about using it. AI tools are fast at drafting once you know what you''re saying - a caption, a week of post ideas, an image description - but they do not know this specific technology, this specific audience, or when a claim crosses from accurate into misleading. The specialist''s real job is doing the understanding work first, then using the tool to save time on the draft, then applying judgment the tool does not have before anything goes out.',
   NULL),
  (2::smallint,
   'Knowing Your Audience and Picking the Right Platform',
   'Match a real audience - a business''s customers, or a program''s real community - to the platform they actually use, instead of posting the same thing everywhere.',
   'An audience of other young people in town needs a different platform and tone than an audience of older community members who mostly use WhatsApp, or a funder who reads a program report. Before creating a single piece of content, name who the audience actually is (age, how they engage, which app or channel they already use) - WhatsApp Business for direct ordering and repeat customers, a public social feed for new-audience discovery, a written report for a funder. Creating the same thing for everywhere without this step wastes effort on the wrong audience.',
   NULL),
  (3::smallint,
   'Developing Distinctive, Interactive Visuals',
   'Use AI image and video tools to create visuals that genuinely stand out and hold attention, while keeping every visual honest about what it actually shows.',
   'A distinctive visual earns attention a text post alone cannot - a short AI-generated video, a striking image, an interactive demo of the tech itself, built with the platform''s own AI Image Creation and AI Video Studio tools (Tech Skills > Creative AI Skills). "Distinctive" means genuinely well-crafted and attention-holding, not just unusual for its own sake - a visual that looks impressive but misrepresents what the real technology, program, or product actually does or looks like is a liability, not an asset, the first time someone notices the gap.',
   'Never let a visual claim or show something about the product, program, or technology that is not actually true or does not actually happen - a misleading image or video damages real trust, not just the post.'),
  (4::smallint,
   'Building a Simple Content Calendar',
   'Plan a week (or month) of content in advance, timed around real audience moments, instead of creating at random.',
   'Creating at random means missing the moments that actually matter - a market day, a program milestone, a local event the audience actually cares about. A simple calendar (even just a short list: day, topic, platform, visual needed) planned ahead of time means there is never a scramble for something to post, and content lands when the audience is actually paying attention.',
   NULL),
  (5::smallint,
   'Reading Your Own Results',
   'Look at basic engagement numbers (views, likes, shares, messages) and explain what they actually show about what is working.',
   'Numbers only matter if you know what question they answer. Content with many views but no messages or shares means it got attention but did not convert - the call-to-action or the visual''s hook needs work, not the reach. Content with fewer views but several direct responses might be reaching exactly the right small audience. The specialist''s job is reading these numbers honestly and adjusting the next plan, not just reporting the numbers back unchanged.',
   NULL)
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes)
WHERE t.pathway_id = (SELECT id FROM public.pathways WHERE slug = 'digital-media-specialist')
  AND t.topic_number = v.topic_number;

UPDATE public.pathway_deep_dives d
SET day_in_the_work = 'A Digital Media Specialist spends the day genuinely understanding the tech or program being represented, turning that understanding into distinctive visuals and posts built with real AI image/video tools, timing content around real audience moments, and checking whether last week''s content actually reached and moved the audience.',
    core_skills = ARRAY['Understanding the tech or program well enough to represent it honestly', 'Knowing a real audience and the right platform for them', 'Developing distinctive, interactive visuals with AI image/video tools', 'Planning a simple content calendar', 'Reading engagement numbers to see what is actually working'],
    curriculum_connection = 'NextVillage teaches this through a dedicated foundations course, then real practice two ways: the existing Entrepreneurship Consultant tool''s marketing & sales consultation category for audience/calendar/results practice, and the platform''s own AI Image Creation and AI Video Studio tools (Creative AI Skills) for the interactive-visuals half.',
    next_step_path = '/trades/digital-media-specialist'
WHERE d.pathway_id = (SELECT id FROM public.pathways WHERE slug = 'digital-media-specialist');

UPDATE public.pathway_plan_steps s
SET description = 'Work through the Digital Media Specialist foundations course: understanding the tech you''re highlighting, knowing your audience, developing distinctive interactive visuals, content calendars, and reading results.',
    next_step_path = '/trades/digital-media-specialist'
WHERE s.pathway_id = (SELECT id FROM public.pathways WHERE slug = 'digital-media-specialist') AND s.step_number = 1;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, 3::smallint, 'Practice building distinctive visuals', 'Using the AI Image Creation and AI Video Studio tools, create real visuals for something you want to highlight, and apply what you learned about honesty and audience.', '/tech-skills/ai-video-studio', 'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'digital-media-specialist'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
