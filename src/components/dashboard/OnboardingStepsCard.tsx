// src/components/dashboard/OnboardingStepsCard.tsx
//
// A persistent, numbered 3-step onboarding roadmap for students/learners —
// a nudge, not a lock: every step stays clickable regardless of the others'
// state, and nothing here blocks picking anything else via the nav. Replaces
// the old RecommendedPathBanner, which only ever showed ONE step at a time
// (whichever was "next"); Kevin wanted all three always visible so a learner
// can see the whole sequence, not just wherever they currently are in it.
//
// The three steps and the "why" behind their order:
//   1. Discover AI       — AI Discovery Camp (tutorial_progress, 5/5 steps).
//   2. Core AI Learning  — the Core Path / Seed-to-Multiplier curriculum
//      (tutorial_progress, 5/5 certification phases). The launch path into
//      tech skills, and everything else on the platform, runs through
//      understanding and using AI first — that's what this step is for.
//   3. Explore Your Path — the mentoring conversation (pathway_shortlist).
//      Marked done once at least one pathway is shortlisted; the resulting
//      curriculum then surfaces separately in YourCurriculumCard.
//
// See memory project_recommended_onboarding_sequence for the full history.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Check } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../hooks/useAuth';

const DISCOVERY_STEPS = 5;
const CORE_PATH_PHASES = 5;

interface Step {
  done: boolean;
  title: string;
  blurb: string;
  ctaLabel: string;
  ctaPath: string;
}

const OnboardingStepsCard: React.FC = () => {
  const { user } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [discoveryDone, setDiscoveryDone] = useState(false);
  const [corePathDone, setCorePathDone] = useState(false);
  const [hasShortlist, setHasShortlist] = useState(false);
  const [journeyStarted, setJourneyStarted] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    (async () => {
      const [{ data: progressRows }, { data: shortlistRows }, { data: journeyData }] = await Promise.all([
        supabase
          .from('tutorial_progress')
          .select('track, completed_steps')
          .eq('user_id', user.id)
          .in('track', ['ai-discovery-camp', 'seed-to-multiplier-curriculum']),
        supabase
          .from('pathway_shortlist')
          .select('pathway_id')
          .eq('status', 'exploring'),
        supabase.rpc('my_journey_session'),
      ]);
      if (cancelled) return;

      setDiscoveryDone(
        ((progressRows ?? []).find(r => r.track === 'ai-discovery-camp')?.completed_steps?.length ?? 0) >= DISCOVERY_STEPS
      );
      setCorePathDone(
        ((progressRows ?? []).find(r => r.track === 'seed-to-multiplier-curriculum')?.completed_steps?.length ?? 0) >= CORE_PATH_PHASES
      );
      setHasShortlist((shortlistRows ?? []).length > 0);
      setJourneyStarted(Array.isArray(journeyData) && journeyData.length > 0);
      setLoaded(true);
    })();

    return () => { cancelled = true; };
  }, [user?.id]);

  if (!loaded) return null;

  const exploring = journeyStarted || hasShortlist;

  const steps: Step[] = [
    {
      done: discoveryDone,
      title: 'Discover AI',
      blurb: 'Five days to get comfortable with AI before anything else — the foundation everything after this builds on.',
      ctaLabel: discoveryDone ? 'Revisit AI Discovery Camp' : 'Start AI Discovery Camp',
      ctaPath: '/tutorials/ai-discovery-camp',
    },
    {
      done: corePathDone,
      title: 'Follow with Core AI Learning',
      blurb: 'The launch path into tech skills — and everything else here — runs through understanding and using AI first: AI Foundations, AI-Ready Skills, Vibe Coding, Web Development, then a Full-Stack capstone.',
      ctaLabel: corePathDone ? 'Revisit the Core Path' : 'Continue the Core Path',
      ctaPath: '/tutorials/seed-to-multiplier',
    },
    {
      done: hasShortlist,
      title: 'Explore Your Path',
      blurb: 'A mentoring conversation to help you think about the kind of work and life you want — and line up your learning to get you there. Totally optional, and you decide where it goes.',
      ctaLabel: exploring ? 'Continue exploring' : 'Start exploring',
      ctaPath: '/pathways',
    },
  ];

  return (
    <div>
      <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500 mb-3 flex items-center gap-1.5">
        <Compass size={15} className="text-indigo-500" />
        Getting Started
      </h2>
      <div className="bg-white rounded-xl shadow-xs border border-gray-200 divide-y divide-gray-100 overflow-hidden">
        {steps.map((s, i) => (
          <div key={s.title} className="flex items-center gap-4 px-5 py-4">
            <div
              className={
                s.done
                  ? 'w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center text-sm font-bold flex-shrink-0'
                  : 'w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-bold flex-shrink-0'
              }
            >
              {s.done ? <Check size={16} /> : i + 1}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-gray-900">{s.title}</p>
              <p className="text-xs text-gray-600 mt-0.5">{s.blurb}</p>
            </div>
            <Link
              to={s.ctaPath}
              className="flex-shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold px-4 py-2 hover:bg-indigo-700 transition-colors"
            >
              {s.ctaLabel}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
};

export default OnboardingStepsCard;
