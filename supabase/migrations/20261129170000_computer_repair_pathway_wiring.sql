-- Wires Computer Repair Technician into the Personalized Learning Journey
-- now that real curriculum exists for it: a foundations teaching page
-- (/trades/computer-repair) and a real-practice consultant page
-- (/community-impact/computer-repair). Same ai_drafted -> published gate as
-- every other pathway content migration.

UPDATE public.pathways
SET curriculum_status = 'foundation_exists'
WHERE name = 'Computer Repair Technician';

INSERT INTO public.pathway_deep_dives (pathway_id, day_in_the_work, core_skills, curriculum_connection, next_step_label, next_step_path, status)
SELECT
  p.id,
  'A computer repair technician spends the day diagnosing real problems people bring in - a laptop that will not turn on, a phone with a cracked screen, a slow or infected device - working through each one safely and explaining the fix in plain language.',
  ARRAY['Structured troubleshooting instead of guessing', 'Basic hardware and software safety practices', 'Honest, clear communication about cost and risk', 'Recognizing when a repair is beyond your current skill'],
  'NextVillage teaches this through a dedicated foundations course, then real practice helping device owners in Together Learning''s community-impact track.',
  'Start with the foundations course',
  '/trades/computer-repair',
  'ai_drafted'
FROM public.pathways p
WHERE p.name = 'Computer Repair Technician'
ON CONFLICT (pathway_id) DO NOTHING;

INSERT INTO public.pathway_plan_steps (pathway_id, step_number, title, description, next_step_path, status)
SELECT p.id, v.step_number, v.title, v.description, v.next_step_path, 'ai_drafted'
FROM (VALUES
  (1::smallint, 'Learn the foundations', 'Work through the Computer Repair foundations course: safety, diagnosing power and software problems, hardware basics, and talking to customers.', '/trades/computer-repair'),
  (2::smallint, 'Practice with real customers', 'Register a real device owner and work through an actual repair, with AI-assisted diagnosis help, in the Computer Repair practice tool.', '/community-impact/computer-repair')
) AS v(step_number, title, description, next_step_path)
JOIN public.pathways p ON p.name = 'Computer Repair Technician'
ON CONFLICT (pathway_id, step_number) DO NOTHING;
