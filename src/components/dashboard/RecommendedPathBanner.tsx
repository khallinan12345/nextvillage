// src/components/dashboard/RecommendedPathBanner.tsx
//
// A nudge, not a lock: suggests the next step in the recommended sequence
// (AI Discovery Camp -> Core Path -> chosen pathway's curriculum) without
// stopping anyone from picking anything else via the nav. English-level
// routing into Foundations is deferred until signup has a real AI-scored
// placement sample — see memory project_recommended_onboarding_sequence.
//
// Reuses each track's own completion signal instead of inventing a new one:
// tutorial_progress for AI Discovery Camp (5 of 5 steps) and Core Path
// (5 of 5 certification phases, mirrored there by SeedToMultiplierCurriculumGuidePage),
// and pathway_shortlist for whether a pathway has been chosen yet.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, ArrowRight } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../hooks/useAuth';

const DISCOVERY_STEPS = 5;
const CORE_PATH_PHASES = 5;

type Recommendation = {
  eyebrow: string;
  title: string;
  blurb: string;
  ctaLabel: string;
  ctaPath: string;
};

const RecommendedPathBanner: React.FC = () => {
  const { user } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [rec, setRec] = useState<Recommendation | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    (async () => {
      const [{ data: progressRows }, { data: shortlistRows }, { data: catalog }] = await Promise.all([
        supabase
          .from('tutorial_progress')
          .select('track, completed_steps')
          .eq('user_id', user.id)
          .in('track', ['ai-discovery-camp', 'seed-to-multiplier-curriculum']),
        supabase
          .from('pathway_shortlist')
          .select('pathway_id, status')
          .eq('status', 'exploring'),
        supabase.rpc('pathway_catalog'),
      ]);
      if (cancelled) return;

      const discoveryDone =
        (progressRows ?? []).find(r => r.track === 'ai-discovery-camp')?.completed_steps?.length >= DISCOVERY_STEPS;
      const corePathDone =
        (progressRows ?? []).find(r => r.track === 'seed-to-multiplier-curriculum')?.completed_steps?.length >= CORE_PATH_PHASES;

      if (!discoveryDone) {
        setRec({
          eyebrow: 'Recommended first step',
          title: 'Start with AI Discovery Camp',
          blurb: 'Five days to get comfortable with AI before anything else — the foundation everything after this builds on.',
          ctaLabel: 'Start AI Discovery Camp',
          ctaPath: '/tutorials/ai-discovery-camp',
        });
      } else if (!corePathDone) {
        setRec({
          eyebrow: 'Recommended next step',
          title: 'Continue the Core Path',
          blurb: 'AI Foundations, AI-Ready Skills, Vibe Coding, Web Development, then a Full-Stack capstone — one ordered path, each step unlocked by passing the one before.',
          ctaLabel: 'Continue the Core Path',
          ctaPath: '/tutorials/seed-to-multiplier',
        });
      } else {
        const shortlist = shortlistRows ?? [];
        if (shortlist.length === 0) {
          setRec({
            eyebrow: 'Recommended next step',
            title: 'Find the pathway that fits you',
            blurb: "You've finished the Core Path — now connect it to a real direction: farming, health, business, teaching, tech, and more.",
            ctaLabel: 'Explore your path',
            ctaPath: '/pathways',
          });
        } else {
          const catalogRows = Array.isArray(catalog) ? catalog : [];
          const chosen = shortlist
            .map(s => catalogRows.find((p: any) => p.id === s.pathway_id))
            .find((p: any) => p?.slug);
          if (chosen) {
            setRec({
              eyebrow: 'Recommended next step',
              title: `Start your ${chosen.name} curriculum`,
              blurb: "You've already shortlisted this one — this is where the hands-on lessons live.",
              ctaLabel: `Start ${chosen.name}`,
              ctaPath: `/trades/${chosen.slug}`,
            });
          } else {
            setRec(null);
          }
        }
      }
      setLoaded(true);
    })();

    return () => { cancelled = true; };
  }, [user?.id]);

  if (!loaded || !rec) return null;

  return (
    <div className="rounded-xl border border-indigo-200 bg-linear-to-r from-indigo-50 to-blue-50 px-5 py-4 flex items-center gap-4">
      <Compass size={22} className="text-indigo-600 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-mono uppercase tracking-wider text-indigo-500 mb-0.5">{rec.eyebrow}</p>
        <p className="text-sm font-bold text-gray-900">{rec.title}</p>
        <p className="text-xs text-gray-600 mt-0.5">{rec.blurb}</p>
      </div>
      <Link
        to={rec.ctaPath}
        className="flex-shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold px-4 py-2 hover:bg-indigo-700 transition-colors"
      >
        {rec.ctaLabel} <ArrowRight size={13} />
      </Link>
    </div>
  );
};

export default RecommendedPathBanner;
