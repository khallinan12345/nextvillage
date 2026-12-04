-- Dashboard columns for the two new Tech Skills certification pages:
-- DocumentStudioCertificationPage.tsx and AIVideoStudioCertificationPage.tsx.
-- Mirrors the existing content_cert_*/fishing_cert_* pattern in
-- supabase/migrations/20260714161826_baseline_full_schema.sql.

ALTER TABLE "public"."dashboard"
  ADD COLUMN IF NOT EXISTS "document_studio_cert_session_id" "text",
  ADD COLUMN IF NOT EXISTS "document_studio_cert_portfolio" "jsonb",
  ADD COLUMN IF NOT EXISTS "document_studio_cert_evaluation" "jsonb",
  ADD COLUMN IF NOT EXISTS "ai_video_studio_cert_session_id" "text",
  ADD COLUMN IF NOT EXISTS "ai_video_studio_cert_portfolio" "jsonb",
  ADD COLUMN IF NOT EXISTS "ai_video_studio_cert_evaluation" "jsonb";

CREATE INDEX IF NOT EXISTS "idx_dashboard_document_studio_cert" ON "public"."dashboard" USING "btree" ("user_id", "activity") WHERE ("activity" = 'Document Studio Certification'::"text");

CREATE INDEX IF NOT EXISTS "idx_dashboard_ai_video_studio_cert" ON "public"."dashboard" USING "btree" ("user_id", "activity") WHERE ("activity" = 'AI Video Studio Certification'::"text");
