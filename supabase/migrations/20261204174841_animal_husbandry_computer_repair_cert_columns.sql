-- Dashboard columns for the two new Community Impact certification pages:
-- AnimalHusbandryCertificationPage.tsx and
-- ComputerRepairTechnicianCertificationPage.tsx. Mirrors the existing
-- fishing_cert_*/agriculture_cert_*/healthcare_cert_* pattern in
-- supabase/migrations/20260714161826_baseline_full_schema.sql.

ALTER TABLE "public"."dashboard"
  ADD COLUMN IF NOT EXISTS "animal_husbandry_cert_session_id" "text",
  ADD COLUMN IF NOT EXISTS "animal_husbandry_cert_portfolio" "jsonb",
  ADD COLUMN IF NOT EXISTS "animal_husbandry_cert_evaluation" "jsonb",
  ADD COLUMN IF NOT EXISTS "computer_repair_cert_session_id" "text",
  ADD COLUMN IF NOT EXISTS "computer_repair_cert_portfolio" "jsonb",
  ADD COLUMN IF NOT EXISTS "computer_repair_cert_evaluation" "jsonb";

CREATE INDEX IF NOT EXISTS "idx_dashboard_animal_husbandry_cert" ON "public"."dashboard" USING "btree" ("user_id", "activity") WHERE ("activity" = 'Animal Husbandry Advisor Certification'::"text");

CREATE INDEX IF NOT EXISTS "idx_dashboard_computer_repair_cert" ON "public"."dashboard" USING "btree" ("user_id", "activity") WHERE ("activity" = 'Computer Repair Technician Certification'::"text");
