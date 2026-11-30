-- Musician / Performing Artist — foundations only. No existing casebook
-- tool fits: music production and honest event promotion don't map to any
-- domain already built. Promotion overlaps loosely with the
-- Entrepreneurship Consultant's marketing-sales category, but the actual
-- craft here (composing, performing, protecting original work) does not,
-- so a clean, self-contained foundations course is the right shape rather
-- than a partial, misleading tool reuse.

UPDATE public.pathways
SET slug = 'musician-performing-artist', curriculum_status = 'foundation_exists'
WHERE name = 'Musician / Performing Artist';

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Musician / Performing Artist', 'Learn to connect with a real audience, use AI production and promotion tools without losing your own voice, and build a sustainable, honest practice.', 'Trade Skills', 'musician-performing-artist', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'musician-performing-artist'
);

INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'What Makes a Performance Actually Connect With a Community',
   'Choose material and a performance style that resonates with a specific real audience, rather than generic content aimed at no one in particular.',
   'A performance built around what the actual community in front of you cares about - its own stories, language, humor, and shared references - connects far more than generic, broadly "safe" material. Knowing the audience you''re actually performing for, and building toward them specifically, is the first real skill here, before any technical ability.',
   NULL,
   'ai_drafted'),
  (2::smallint,
   'Using AI Music Production Tools Well',
   'Use AI tools to help with composition, arrangement, or mixing ideas, while keeping your own voice and performance at the center.',
   'AI production tools can speed up generating a chord progression, suggesting an arrangement, or cleaning up a mix, which is genuinely useful. But a live performer''s own voice, timing, and presence are what an audience actually connects with - treating AI tools as help with the technical side, not a replacement for the performance itself, keeps the work honest and keeps it yours.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Promoting Your Work Honestly With AI Tools',
   'Use AI tools to help promote a performance or event while keeping every claim about the event itself accurate.',
   'AI tools can speed up writing promotional posts, but overselling an event - promising a bigger show, more performers, or different content than what will actually happen - damages trust with a community fast, especially when word travels between neighbors. Every promotional claim should describe the actual event, not an exaggerated version of it.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Protecting Your Original Work and Respecting Others''',
   'Explain the basics of protecting your own original music and respecting copyright when performing or referencing someone else''s work.',
   'Performing a cover song, sampling existing music, or using an AI tool that generates something resembling an existing copyrighted work all carry real copyright considerations - crediting the original creator, and understanding what performing a cover in a given setting actually requires, protects both the original artist and the performer. The same respect applies to one''s own original work: it is worth protecting deliberately, not assuming it will simply be respected by others.',
   NULL,
   'ai_drafted'),
  (5::smallint,
   'Building a Sustainable Practice: Pricing, Bookings, and Community Trust',
   'Set a fair price for a performance, manage bookings reliably, and build the kind of community trust that leads to repeat work.',
   'A performer who prices fairly, shows up reliably, and is honest about what they can deliver builds a reputation that brings repeat bookings - in a small community, that reputation travels faster than almost any promotion could. Treating the business side (pricing, showing up on time, honoring what was agreed) with the same care as the performance itself is what makes this a sustainable practice, not just a one-off gig.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'musician-performing-artist'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A musician or performing artist spends the day connecting with a real community audience, using AI production and promotion tools to support (not replace) their own voice and honesty, respecting copyright, and running the business side reliably enough to build real trust.',
  ARRAY['Choosing material that connects with a specific real audience', 'Using AI music production tools as support, not a replacement for performance', 'Promoting an event honestly', 'Respecting copyright for covers, samples, and AI-generated content', 'Pricing fairly and building community trust through reliability'],
  'NextVillage teaches this through a dedicated foundations course. There is no separate practice tool for this pathway - music production and honest event promotion don''t map to any existing community-impact tool.',
  'Start with the foundations course',
  '/trades/musician-performing-artist',
  'ai_drafted'
FROM public.pathways p
WHERE p.slug = 'musician-performing-artist'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Musician / Performing Artist foundations course: connecting with your audience, AI production tools, honest promotion, copyright basics, and building a sustainable practice.', '/trades/musician-performing-artist')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.slug = 'musician-performing-artist'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
