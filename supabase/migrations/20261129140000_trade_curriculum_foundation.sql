-- Foundation for vocational "trade" curriculum — the generic piece reusable
-- across every future pathway (electrician, welder, mechanic, etc.), piloted
-- here with Computer Repair Technician. A learner's own stated interest
-- (current_learner_goal(), set via the Pathways Explorer, previously unused
-- anywhere) is pulled into the coaching prompt so the same generic content
-- gets applied differently per learner, per Kevin's design direction.

ALTER TABLE public.pathways ADD COLUMN IF NOT EXISTS slug text UNIQUE;
COMMENT ON COLUMN public.pathways.slug IS 'URL slug for pathways with a real trade-skills page (/trades/:slug), e.g. computer-repair. Null for pathways with no dedicated page yet.';

UPDATE public.pathways SET slug = 'computer-repair' WHERE name = 'Computer Repair Technician';

CREATE TABLE IF NOT EXISTS public.trade_curriculum_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pathway_id uuid NOT NULL REFERENCES public.pathways(id) ON DELETE CASCADE,
  topic_number smallint NOT NULL CHECK (topic_number > 0),
  title text NOT NULL,
  learning_objective text NOT NULL,
  teaching_notes text NOT NULL,
  safety_notes text,
  status text NOT NULL DEFAULT 'ai_drafted' CHECK (status IN ('ai_drafted', 'reviewed', 'published')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pathway_id, topic_number)
);
COMMENT ON TABLE public.trade_curriculum_topics IS 'Generic, reusable ordered curriculum content for any vocational "trade" pathway with a /trades/:slug page. AI-drafted first, reviewed and edited by staff; only status = published is ever shown to a learner.';

DROP TRIGGER IF EXISTS trade_curriculum_topics_touch ON public.trade_curriculum_topics;
CREATE TRIGGER trade_curriculum_topics_touch BEFORE UPDATE ON public.trade_curriculum_topics
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.trade_curriculum_topics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trade_curriculum_topics FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.trade_curriculum_topics TO authenticated;
GRANT ALL ON public.trade_curriculum_topics TO service_role;

-- is_platform_team() already exists (platform_administrator / research_lead / site_administrator).
DROP POLICY IF EXISTS trade_curriculum_topics_select ON public.trade_curriculum_topics;
CREATE POLICY trade_curriculum_topics_select ON public.trade_curriculum_topics
  FOR SELECT TO authenticated
  USING (status = 'published' OR public.is_platform_team());

-- pathway_catalog() must now also expose slug; Postgres requires dropping a
-- TABLE-returning function before changing its output column list.
DROP FUNCTION IF EXISTS public.pathway_catalog();
CREATE FUNCTION public.pathway_catalog()
RETURNS TABLE(
  id uuid, cluster_key text, cluster_label text, name text,
  community_impact text, ai_integration text,
  curriculum_status text, curriculum_note text,
  reach text, outlook_score smallint, outlook_rationale text, outlook_source text,
  slug text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT p.id, p.cluster_key, p.cluster_label, p.name,
         p.community_impact, p.ai_integration,
         p.curriculum_status, p.curriculum_note,
         r.reach, r.outlook_score, r.rationale, r.source,
         p.slug
  FROM pathways p
  LEFT JOIN pathway_demand_ratings r
    ON r.pathway_id = p.id AND r.region = 'rough_estimate_general'
  ORDER BY p.cluster_key, p.name;
$function$;
REVOKE ALL ON FUNCTION public.pathway_catalog() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pathway_catalog() TO authenticated;

-- Seed Computer Repair Technician's foundations content (ai_drafted, pending
-- Kevin's review) — ordinary, well-established electronics-repair practice,
-- not jurisdiction-specific or high-injury-risk content.
INSERT INTO public.trade_curriculum_topics (pathway_id, topic_number, title, learning_objective, teaching_notes, safety_notes, status)
SELECT p.id, v.topic_number, v.title, v.learning_objective, v.teaching_notes, v.safety_notes, 'ai_drafted'
FROM (VALUES
  (1::smallint,
   'Safety and Your Toolkit',
   'Know the basic safety steps to take before opening any device, and why each one matters.',
   'Before opening any device: unplug it and, where possible, remove the battery. Protect against static electricity, which can silently destroy components — touch a bare metal surface (or use an anti-static mat or wrist strap if you have one) before touching the inside of a device. Use the correct size and type of screwdriver so you do not strip a screw head. Keep screws organized by where they came from, since devices often use several different sizes.',
   'Swollen or visibly damaged batteries need special care: never puncture, bend, or apply heat to one. If you find one, isolate the device from anything flammable and handle it as little as possible until it can be disposed of safely.',
   'ai_drafted'),
  (2::smallint,
   'Diagnosing Power and Startup Problems',
   'Work through a structured, repeatable process for a device that will not turn on.',
   'Start with the simplest possible causes before assuming the worst: is the device actually connected to power, is the cable and outlet both known-good (test with another device if you can), does a charging light come on. If there is truly no response, check for any sign of life at all — a fan spinning, a vibration, a faint sound — since that tells you whether the problem is likely the battery, the charging circuit, or something deeper on the motherboard. Work through possibilities one at a time rather than guessing.',
   NULL,
   'ai_drafted'),
  (3::smallint,
   'Diagnosing Software and Performance Problems',
   'Tell the difference between a hardware problem and a software problem, and know the safe first steps for each.',
   'A device that is slow, freezes, crashes, or gets stuck restarting is often a software problem, not a hardware one. Safe first steps: a full restart, checking how much storage space is free, checking whether the device is overheating, and starting in a minimal "safe" mode if the system has one. If performance problems started right after installing something new, that is usually the first thing to look at.',
   NULL,
   'ai_drafted'),
  (4::smallint,
   'Hardware Repair Basics',
   'Approach a physical repair (screen, battery, port, keyboard) methodically, so you do not lose parts or make the problem worse.',
   'Before starting a physical repair: look up guidance for that specific model, since devices vary a lot in how they come apart. Work over a tray or container so small screws and parts do not get lost. Keep parts and screws grouped by the step you removed them in. Test that the repair actually worked before fully closing the device back up — it is much easier to fix a mistake before everything is reassembled.',
   'Only use a replacement battery from a reputable source, and never force a battery into place — a damaged battery is a fire risk.',
   'ai_drafted'),
  (5::smallint,
   'Talking With the Person Bringing You Their Device',
   'Practice the conversation skills that come before and after the technical work — just as important as the repair itself.',
   'Ask clear questions to understand what happened and when (what were they doing when it stopped working, has this happened before). Be honest about what you can and cannot fix, what it will likely cost, and how long it will take — and be willing to say when a repair is beyond what you can currently do, rather than guessing. Before any repair that could lose data, ask whether the person has a backup, and suggest making one if they do not.',
   NULL,
   'ai_drafted')
) AS v(topic_number, title, learning_objective, teaching_notes, safety_notes, status)
JOIN public.pathways p ON p.slug = 'computer-repair'
ON CONFLICT (pathway_id, topic_number) DO NOTHING;
