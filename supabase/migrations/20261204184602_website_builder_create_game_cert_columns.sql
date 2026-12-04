-- Dashboard columns for the two new Tech Skills certification pages:
-- WebsiteBuilderCertificationPage.tsx and CreateGameCertificationPage.tsx.
-- Mirrors the existing content_cert_*/fishing_cert_* pattern in
-- supabase/migrations/20260714161826_baseline_full_schema.sql.

ALTER TABLE "public"."dashboard"
  ADD COLUMN IF NOT EXISTS "website_builder_cert_session_id" "text",
  ADD COLUMN IF NOT EXISTS "website_builder_cert_portfolio" "jsonb",
  ADD COLUMN IF NOT EXISTS "website_builder_cert_evaluation" "jsonb",
  ADD COLUMN IF NOT EXISTS "create_game_cert_session_id" "text",
  ADD COLUMN IF NOT EXISTS "create_game_cert_portfolio" "jsonb",
  ADD COLUMN IF NOT EXISTS "create_game_cert_evaluation" "jsonb";

CREATE INDEX IF NOT EXISTS "idx_dashboard_website_builder_cert" ON "public"."dashboard" USING "btree" ("user_id", "activity") WHERE ("activity" = 'Website Builder Certification'::"text");

CREATE INDEX IF NOT EXISTS "idx_dashboard_create_game_cert" ON "public"."dashboard" USING "btree" ("user_id", "activity") WHERE ("activity" = 'Create Game Certification'::"text");
