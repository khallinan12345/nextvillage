-- Wires the existing "Building a Real Database in Supabase" Guide
-- (SupabaseDatabaseGuidePage.tsx, /tutorials/supabase-database) into the
-- already-published "AI-Assisted Software / App Developer" pathway, as
-- step 4 -- right before Full-Stack Development. Web Development (step 3)
-- is explicitly front-end-only ("No database needed: this is a pure
-- front-end site"), and the Guide's own Episode 3 completion message
-- already tells learners Full-Stack Development is the next step after
-- it, so this closes the loop the Guide already assumed existed. Existing
-- steps 4-7 shift up to 5-8, updated in descending order so no two rows
-- share a step_number mid-migration -- same pattern used for the
-- Cybersecurity pathway.

UPDATE public.pathway_plan_steps SET step_number = 8
WHERE pathway_id = (SELECT id FROM public.pathways WHERE name = 'AI-Assisted Software / App Developer') AND step_number = 7;

UPDATE public.pathway_plan_steps SET step_number = 7
WHERE pathway_id = (SELECT id FROM public.pathways WHERE name = 'AI-Assisted Software / App Developer') AND step_number = 6;

UPDATE public.pathway_plan_steps SET step_number = 6
WHERE pathway_id = (SELECT id FROM public.pathways WHERE name = 'AI-Assisted Software / App Developer') AND step_number = 5;

UPDATE public.pathway_plan_steps SET step_number = 5
WHERE pathway_id = (SELECT id FROM public.pathways WHERE name = 'AI-Assisted Software / App Developer') AND step_number = 4;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, 4::smallint, 'Design a real database, with real rules',
  'Work through Building a Real Database in Supabase: create your own free Supabase project, hand-write the SQL for a table with constraints, connect a second table with a real foreign key, and lock both down with Row Level Security.',
  '/tutorials/supabase-database', 'ai_drafted'
FROM public.pathways p
WHERE p.name = 'AI-Assisted Software / App Developer'
ON CONFLICT (pathway_id, step_number) DO NOTHING;

UPDATE public.pathway_deep_dives d
SET core_skills = array_append(d.core_skills, 'Designing a database schema with real constraints, foreign keys, and Row Level Security'),
    status = 'ai_drafted'
FROM public.pathways p
WHERE d.pathway_id = p.id AND p.name = 'AI-Assisted Software / App Developer';
