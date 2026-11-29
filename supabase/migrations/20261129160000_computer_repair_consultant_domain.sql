-- Computer Repair Technician — practice (consultant) domain, reusing the
-- existing "advisor casebook" engine (AdvisorCasebookPage.tsx) that already
-- powers Agriculture, Fishing, and Animal Husbandry. Schema mirrors
-- agriculture_farmers / agriculture_consultations exactly — same columns,
-- same RLS shape, same security_invoker summary view — just renamed for
-- this domain. A learner registers a real device owner with a real problem
-- and gets AI-assisted diagnosis help; this stores that person's name and
-- phone number (non-user PII), so it gets the same under-13 "no records
-- about others" lockout as every sibling domain.

CREATE TABLE IF NOT EXISTS public.computer_repair_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  youth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_name text NOT NULL,
  village text NOT NULL,
  phone text,
  device_types jsonb NOT NULL DEFAULT '[]',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crc_clients_youth_user_id ON public.computer_repair_clients(youth_user_id);

CREATE TABLE IF NOT EXISTS public.computer_repair_consultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  youth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.computer_repair_clients(id) ON DELETE CASCADE,
  consultation_type text NOT NULL CHECK (consultation_type IN (
    'wont-turn-on', 'slow-performance', 'physical-damage',
    'battery-charging', 'network-connectivity', 'virus-malware'
  )),
  problem_summary text NOT NULL,
  ai_advice text,
  urgency_level text CHECK (urgency_level IN ('low', 'medium', 'high', 'urgent')),
  youth_actions_taken text,
  conversation_history jsonb NOT NULL DEFAULT '[]',
  follow_up_needed boolean NOT NULL DEFAULT false,
  follow_up_date date,
  follow_up_notes text,
  resolved boolean NOT NULL DEFAULT false,
  resolved_at timestamptz,
  resolution_outcome text CHECK (resolution_outcome IN ('applied', 'partially_applied', 'not_applied')),
  resolution_narrative text,
  resolution_value_amount numeric,
  resolution_value_unit text CHECK (resolution_value_unit IN ('NGN', 'devices_fixed', 'hours', 'other')),
  resolution_value_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crc_consultations_created_at ON public.computer_repair_consultations(created_at);
CREATE INDEX IF NOT EXISTS idx_crc_consultations_client_id ON public.computer_repair_consultations(client_id);
CREATE INDEX IF NOT EXISTS idx_crc_consultations_youth_user_id ON public.computer_repair_consultations(youth_user_id);
CREATE INDEX IF NOT EXISTS idx_crc_consultations_follow_up ON public.computer_repair_consultations(follow_up_needed)
  WHERE follow_up_needed = true AND resolved = false;

DROP TRIGGER IF EXISTS trg_crc_clients_updated_at ON public.computer_repair_clients;
CREATE TRIGGER trg_crc_clients_updated_at BEFORE UPDATE ON public.computer_repair_clients
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_crc_consultations_updated_at ON public.computer_repair_consultations;
CREATE TRIGGER trg_crc_consultations_updated_at BEFORE UPDATE ON public.computer_repair_consultations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE VIEW public.computer_repair_client_summary
WITH (security_invoker = true) AS
SELECT
  c.id, c.youth_user_id, c.client_name, c.village, c.phone, c.device_types, c.notes,
  c.created_at, c.updated_at,
  count(cc.id) AS total_consultations,
  count(cc.id) FILTER (WHERE cc.resolved = false) AS open_cases,
  max(cc.created_at) AS last_consultation_at
FROM public.computer_repair_clients c
LEFT JOIN public.computer_repair_consultations cc ON cc.client_id = c.id
GROUP BY c.id;

ALTER TABLE public.computer_repair_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.computer_repair_consultations ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.computer_repair_clients TO anon, authenticated, service_role;
GRANT ALL ON public.computer_repair_consultations TO anon, authenticated, service_role;
GRANT SELECT ON public.computer_repair_client_summary TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Youth advisor: select own cr clients" ON public.computer_repair_clients;
CREATE POLICY "Youth advisor: select own cr clients" ON public.computer_repair_clients FOR SELECT USING (auth.uid() = youth_user_id);
DROP POLICY IF EXISTS "Youth advisor: insert own cr clients" ON public.computer_repair_clients;
CREATE POLICY "Youth advisor: insert own cr clients" ON public.computer_repair_clients FOR INSERT WITH CHECK (auth.uid() = youth_user_id);
DROP POLICY IF EXISTS "Youth advisor: update own cr clients" ON public.computer_repair_clients;
CREATE POLICY "Youth advisor: update own cr clients" ON public.computer_repair_clients FOR UPDATE USING (auth.uid() = youth_user_id);
DROP POLICY IF EXISTS "Youth advisor: delete own cr clients" ON public.computer_repair_clients;
CREATE POLICY "Youth advisor: delete own cr clients" ON public.computer_repair_clients FOR DELETE USING (auth.uid() = youth_user_id);

DROP POLICY IF EXISTS "Youth advisor: select own cr consultations" ON public.computer_repair_consultations;
CREATE POLICY "Youth advisor: select own cr consultations" ON public.computer_repair_consultations FOR SELECT USING (auth.uid() = youth_user_id);
DROP POLICY IF EXISTS "Youth advisor: insert own cr consultations" ON public.computer_repair_consultations;
CREATE POLICY "Youth advisor: insert own cr consultations" ON public.computer_repair_consultations FOR INSERT WITH CHECK (auth.uid() = youth_user_id);
DROP POLICY IF EXISTS "Youth advisor: update own cr consultations" ON public.computer_repair_consultations;
CREATE POLICY "Youth advisor: update own cr consultations" ON public.computer_repair_consultations FOR UPDATE USING (auth.uid() = youth_user_id);
DROP POLICY IF EXISTS "Youth advisor: delete own cr consultations" ON public.computer_repair_consultations;
CREATE POLICY "Youth advisor: delete own cr consultations" ON public.computer_repair_consultations FOR DELETE USING (auth.uid() = youth_user_id);

DROP POLICY IF EXISTS "Admins can view all computer repair consultations" ON public.computer_repair_consultations;
CREATE POLICY "Admins can view all computer repair consultations" ON public.computer_repair_consultations FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = ANY (ARRAY['leader'::public.user_role, 'platform_administrator'::public.user_role]))
);

-- Same under-13 lockout as every sibling advisor-casebook domain
-- (viewer_is_young() already exists — 20261014220000_under13_no_records_about_others.sql).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['computer_repair_clients', 'computer_repair_consultations'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS no_records_about_others_for_young ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY no_records_about_others_for_young ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (NOT (SELECT public.viewer_is_young()))',
      t);
  END LOOP;
END $$;
