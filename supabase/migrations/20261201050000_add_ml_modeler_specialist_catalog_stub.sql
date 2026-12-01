-- Tracks "Machine Learning Modeler / Specialist" as a future tech pathway,
-- per Kevin's request to log it as an action item. No curriculum content
-- yet -- this is a catalog stub only, same shape as every other
-- curriculum_status='future' row, so it surfaces naturally in the same
-- "what tech pathway remains" query used earlier this session.

INSERT INTO public.pathways (cluster_key, cluster_label, name, community_impact, ai_integration, curriculum_status, curriculum_note)
SELECT 'tech', 'Technology & AI', 'Machine Learning Modeler / Specialist',
  'Builds and tunes predictive models for local needs -- crop yield, disease risk, demand forecasting -- using real data.',
  'Trains, evaluates, and tunes machine learning models; works alongside AI tools throughout rather than coding from scratch.',
  'future', NULL
WHERE NOT EXISTS (
  SELECT 1 FROM public.pathways WHERE cluster_key = 'tech' AND name = 'Machine Learning Modeler / Specialist'
);

INSERT INTO public.pathway_demand_ratings (pathway_id, reach, outlook_score, rationale)
SELECT p.id, 'global', 3, 'Real global demand, but needs deeper specialized ML skill than most other tech pathways here assume.'
FROM public.pathways p
WHERE p.name = 'Machine Learning Modeler / Specialist'
AND NOT EXISTS (
  SELECT 1 FROM public.pathway_demand_ratings r WHERE r.pathway_id = p.id
);
