-- Dashboard columns for the two new Tech Skills certification pages:
-- ModelCustomizerLabCertificationPage.tsx and
-- TeamSoftwareDevelopmentCertificationPage.tsx. Mirrors the existing
-- content_cert_*/fishing_cert_* pattern in
-- supabase/migrations/20260714161826_baseline_full_schema.sql.

ALTER TABLE "public"."dashboard"
  ADD COLUMN IF NOT EXISTS "model_customizer_cert_session_id" "text",
  ADD COLUMN IF NOT EXISTS "model_customizer_cert_portfolio" "jsonb",
  ADD COLUMN IF NOT EXISTS "model_customizer_cert_evaluation" "jsonb",
  ADD COLUMN IF NOT EXISTS "team_dev_cert_session_id" "text",
  ADD COLUMN IF NOT EXISTS "team_dev_cert_portfolio" "jsonb",
  ADD COLUMN IF NOT EXISTS "team_dev_cert_evaluation" "jsonb";

CREATE INDEX IF NOT EXISTS "idx_dashboard_model_customizer_cert" ON "public"."dashboard" USING "btree" ("user_id", "activity") WHERE ("activity" = 'AI Model Customizer Certification'::"text");

CREATE INDEX IF NOT EXISTS "idx_dashboard_team_dev_cert" ON "public"."dashboard" USING "btree" ("user_id", "activity") WHERE ("activity" = 'Team Software Development Certification'::"text");
