// src/components/dashboard/OnboardingStepsCard.tsx
//
// "Your curriculum" — the learner's path, stated plainly at the top of the Dashboard.
//
// A nudge, not a lock: every step stays clickable and nothing here blocks the menu. The card
// exists because a new learner faces a very large site; it has to say, in words a young
// learner can follow, what the curriculum IS, what they will make, and which ONE step to do
// next (that row is highlighted and carries the filled button).
//
// The three steps and the "why" behind their order:
//   1. AI Discovery       — five days of making things with AI (tutorial_progress, day-1..day-5).
//                           It sends learners to Use Claude and the Creative AI tools.
//   2. Core Curriculum    — the Seed-to-Multiplier Core Path: five steps, each ending in a
//                           certification that opens the next. Progress is read from the same
//                           `evaluations` rows the Core Path page uses (>= Proficient), so a
//                           learner who passed a certificate without opening that page still
//                           gets credit. tutorial_progress is kept as a fallback.
//   3. Explore Your Path  — the mentoring conversation (pathway_shortlist). Done once at least
//                           one pathway is shortlisted; the resulting curriculum then appears
//                           in YourCurriculumCard.
//
// Once a learner has finished AI Discovery AND earned a first certificate the card shrinks to
// a compact checklist (no explanations), so established learners are not nagged.
//
// See memory project_recommended_onboarding_sequence and nextvillage_guided_start_decisions.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Check } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../hooks/useAuth';
import { CORE_CERT_TYPES, buildSteps } from '../../lib/onboardingCurriculum';

const PROFICIENT = 2;

const OnboardingStepsCard: React.FC = () => {
  const { user } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [discoveryDays, setDiscoveryDays] = useState<string[]>([]);
  const [certsPassed, setCertsPassed] = useState(0);
  const [hasShortlist, setHasShortlist] = useState(false);
  const [journeyStarted, setJourneyStarted] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    (async () => {
      const [{ data: progressRows }, { data: evalRows }, { data: shortlistRows }, { data: journeyData }] = await Promise.all([
        supabase
          .from('tutorial_progress')
          .select('track, completed_steps')
          .eq('user_id', user.id)
          .in('track', ['ai-discovery-camp', 'seed-to-multiplier-curriculum']),
        supabase
          .from('evaluations')
          .select('activity_type, overall_score')
          .eq('user_id', user.id)
          .in('activity_type', [...CORE_CERT_TYPES]),
        supabase
          .from('pathway_shortlist')
          .select('pathway_id')
          .eq('status', 'exploring'),
        supabase.rpc('my_journey_session'),
      ]);
      if (cancelled) return;

      const discovery = (progressRows ?? []).find(r => r.track === 'ai-discovery-camp');
      const core = (progressRows ?? []).find(r => r.track === 'seed-to-multiplier-curriculum');
      const passedTypes = new Set(
        (evalRows ?? [])
          .filter(r => Number(r.overall_score) >= PROFICIENT)
          .map(r => r.activity_type as string)
      );

      setDiscoveryDays((discovery?.completed_steps as string[] | undefined) ?? []);
      setCertsPassed(Math.min(
        CORE_CERT_TYPES.length,
        Math.max(passedTypes.size, (core?.completed_steps as string[] | undefined)?.length ?? 0)
      ));
      setHasShortlist((shortlistRows ?? []).length > 0);
      setJourneyStarted(Array.isArray(journeyData) && journeyData.length > 0);
      setLoaded(true);
    })();

    return () => { cancelled = true; };
  }, [user?.id]);

  if (!loaded) return null;

  const steps = buildSteps({
    discoveryDays,
    certsPassed,
    hasShortlist,
    exploring: journeyStarted || hasShortlist,
  });
  const nextIndex = steps.findIndex(s => !s.done);
  const allDone = nextIndex === -1;
  // Established learners (Discovery finished + a first certificate) get the short checklist.
  const compact = steps[0].done && certsPassed >= 1;

  return (
    <section aria-labelledby="your-curriculum-heading">
      <h2
        id="your-curriculum-heading"
        className="text-xl font-bold text-gray-900 flex items-center gap-2"
      >
        <Compass size={20} className="text-indigo-500" />
        Your curriculum
      </h2>
      {!compact && (
        <p className="text-sm text-gray-600 mt-1 mb-3">
          {allDone
            ? 'You have finished all three steps. Everything in the menu is yours to explore.'
            : 'Here is your path, in order. Do the highlighted step next.'}
        </p>
      )}
      <div className={`bg-white rounded-xl shadow-xs border border-gray-200 divide-y divide-gray-100 overflow-hidden ${compact ? 'mt-3' : ''}`}>
        {steps.map((s, i) => {
          const isNext = i === nextIndex;
          return (
            <div
              key={s.key}
              data-testid={`curriculum-step-${s.key}`}
              data-next={isNext ? 'true' : 'false'}
              className={`flex items-center gap-4 px-5 ${compact ? 'py-3' : 'py-4'} ${isNext ? 'bg-indigo-50 border-l-4 border-indigo-500' : 'border-l-4 border-transparent'}`}
            >
              <div
                className={
                  s.done
                    ? 'w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center text-sm font-bold flex-shrink-0'
                    : 'w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-bold flex-shrink-0'
                }
                aria-label={s.done ? 'Done' : `Step ${i + 1}`}
              >
                {s.done ? <Check size={16} /> : i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-900 flex flex-wrap items-center gap-x-2 gap-y-1">
                  {s.title}
                  <span className="text-xs font-medium text-gray-500">{s.meta}</span>
                  {isNext && (
                    <span className="text-[11px] font-bold uppercase tracking-wide bg-indigo-600 text-white rounded-full px-2 py-0.5">
                      Do this next
                    </span>
                  )}
                </p>
                {!compact && <p className="text-xs text-gray-600 mt-0.5">{s.blurb}</p>}
                {s.progress && (!compact || !s.done) && (
                  <div className="mt-2">
                    <p className="text-xs font-semibold text-gray-700">
                      {s.progress.done} of {s.progress.total} {s.progress.label}
                    </p>
                    <div className="mt-1 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-gray-200" aria-hidden="true">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${Math.round((s.progress.done / s.progress.total) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
              <Link
                to={s.ctaPath}
                className={
                  isNext
                    ? 'flex-shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold px-4 py-2 hover:bg-indigo-700 transition-colors'
                    : 'flex-shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white text-indigo-700 text-xs font-semibold px-4 py-2 hover:bg-indigo-50 transition-colors'
                }
              >
                {s.ctaLabel}
              </Link>
            </div>
          );
        })}
      </div>
      {!compact && (
        <p className="text-xs text-gray-600 mt-3">
          Not sure what to do next? Ask your mentor. If English is hard right now, try{' '}
          <Link to="/english-skills" className="font-semibold text-indigo-700 underline">English Skills</Link> first.
          The rest of the menu is open too, but this order works best.
        </p>
      )}
    </section>
  );
};

export default OnboardingStepsCard;
