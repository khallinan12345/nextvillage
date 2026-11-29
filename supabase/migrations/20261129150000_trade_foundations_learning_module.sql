-- One real learning_modules row per trade foundations page, so its progress
-- can reuse the existing dashboard table exactly as every other tutoring
-- page does (the dashboard.user_id+learning_module_id unique constraint is
-- what makes that safe — a NULL learning_module_id would not dedupe).
-- The actual curriculum content lives in trade_curriculum_topics, not in
-- ai_facilitator_instructions here; TradeFoundationsPage builds its own
-- prompt from the DB topics via src/lib/tradeFoundationsPrompt.ts.

INSERT INTO public.learning_modules (title, description, category, sub_category, public, learning_or_certification)
SELECT 'Computer Repair Technician', 'Learn to safely diagnose and repair common computer and phone problems.', 'Trade Skills', 'computer-repair', 1, 'learning'
WHERE NOT EXISTS (
  SELECT 1 FROM public.learning_modules WHERE category = 'Trade Skills' AND sub_category = 'computer-repair'
);
