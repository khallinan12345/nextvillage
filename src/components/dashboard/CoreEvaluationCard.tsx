// src/components/dashboard/CoreEvaluationCard.tsx
//
// Shown on the Dashboard once a learner has filled every slot of both Core Path grids
// (AI Foundations and AI-Ready Skills), and as a "so far" version from halfway on. It says where they stand in each category, names what
// they did well first, and suggests where to keep practising. It is meant to encourage: it never
// ranks, blocks or scolds. See src/lib/coreEvaluation.ts for the rules.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sprout } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { GRID_STEPS, buildGridProgress, type ModuleRow, type DashboardRow } from '../../lib/coreGrid';
import {
  evaluateCore, summaryLine, LEVEL_LABEL, PARTIAL_FROM, type EvalRow, type StepEvaluation, type Level,
} from '../../lib/coreEvaluation';

const PRACTICE_PATH: Record<string, string> = {
  'ai-foundations': '/learning/ai',
  'ai-ready-skills': '/learning/skills',
};

const LEVEL_STYLE: Record<Level, string> = {
  none: 'bg-gray-100 text-gray-600',
  developing: 'bg-amber-100 text-amber-800',
  proficient: 'bg-emerald-100 text-emerald-800',
  strong: 'bg-emerald-200 text-emerald-900',
};

interface Props { userId: string }

const CoreEvaluationCard: React.FC<Props> = ({ userId }) => {
  const [evaluation, setEvaluation] = useState<StepEvaluation[] | null>(null);
  const [filled, setFilled] = useState({ done: 0, total: 0, finished: false });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: rows } = await supabase
        .from('dashboard')
        .select(
          'learning_module_id, progress, certification_evaluation_score, updated_at, ' +
          'certification_evaluation_UNESCO_1_score, certification_evaluation_UNESCO_2_score, ' +
          'certification_evaluation_UNESCO_3_score, certification_evaluation_UNESCO_4_score',
        )
        .eq('user_id', userId)
        .in('progress', ['started', 'completed']);
      const evalRows = (rows ?? []) as unknown as EvalRow[];
      const ids = Array.from(new Set(evalRows.map(r => r.learning_module_id).filter(Boolean))) as string[];
      let modules: ModuleRow[] = [];
      if (ids.length > 0) {
        const { data: mods } = await supabase
          .from('learning_modules')
          .select('learning_module_id, category, sub_category, user_id')
          .in('learning_module_id', ids);
        modules = (mods ?? []) as ModuleRow[];
      }
      if (cancelled) return;
      const gridRows = evalRows as unknown as DashboardRow[];
      const grids = Object.values(GRID_STEPS).map(step => buildGridProgress(step, userId, gridRows, modules));
      const done = grids.reduce((n, g) => n + g.filled, 0);
      const total = grids.reduce((n, g) => n + g.total, 0);
      const finished = grids.every(g => g.complete);
      setFilled({ done, total, finished });
      setEvaluation(finished || done >= PARTIAL_FROM ? evaluateCore(evalRows, modules) : null);
    })();
    return () => { cancelled = true; };
  }, [userId]);

  if (!evaluation) return null;

  const { finished } = filled;
  const allGood = finished && evaluation.every(s => s.practice.length === 0);

  return (
    <div data-testid="core-evaluation-card">
      <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500 mb-3 flex items-center gap-1.5">
        <Sprout size={15} className="text-emerald-600" />
        {finished ? 'How you are growing' : 'How you are growing so far'}
      </h2>
      <div className="bg-white rounded-xl shadow-xs border border-gray-200 px-5 py-4 flex flex-col gap-4">
        <p className="text-sm text-gray-800 font-medium">
          {finished
            ? (allGood
                ? 'You finished the Core activities in AI Learning and AI Ready Skills, and you are Proficient in every area. That is a real achievement.'
                : 'You finished the Core activities in AI Learning and AI Ready Skills. That is a real achievement. Here is where you are, and where a little more practice will help most.')
            : `You have filled ${filled.done} of ${filled.total} Core slots. Great work so far. Here is where you stand today, and it will keep changing as you do more.`}
        </p>
        {evaluation.map(step => (
          <section key={step.stepId} aria-label={step.title}>
            <h3 className="text-sm font-semibold text-gray-900">{step.title}</h3>
            <p className="text-sm text-gray-600 mt-0.5">{summaryLine(step)}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {step.categories.map(c => (
                <li key={c.pageId} className={`rounded-full px-3 py-1 text-xs font-medium ${LEVEL_STYLE[c.level]}`}>
                  {c.label}: {LEVEL_LABEL[c.level]}
                </li>
              ))}
            </ul>
            {step.practice.length > 0 && (
              <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
                <p className="text-sm font-semibold text-amber-900">Keep practising. You are getting there.</p>
                <ul className="mt-1 flex flex-col gap-1">
                  {step.practice.map(p => (
                    <li key={`${p.kind}-${p.pageId}`} className="text-sm text-gray-700">
                      {p.label}:{' '}
                      <Link to={PRACTICE_PATH[step.stepId]} className="text-indigo-700 underline font-medium">
                        Try another activity
                      </Link>
                      {' or '}
                      <Link
                        to={`${PRACTICE_PATH[step.stepId]}?create=1&category=${p.pageId}`}
                        className="text-indigo-700 underline font-medium"
                      >
                        make one about something you love
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {step.notStarted.length > 0 && step.notStarted.length < step.categories.length && (
              <p className="mt-2 text-sm text-gray-600">
                Ready when you are:{' '}
                {step.notStarted.map((n, i) => (
                  <React.Fragment key={n.pageId}>
                    {i > 0 && ', '}
                    <Link to={PRACTICE_PATH[step.stepId]} className="text-indigo-700 underline font-medium">{n.label}</Link>
                  </React.Fragment>
                ))}
              </p>
            )}
            {step.notStarted.length === step.categories.length && (
              <p className="mt-2 text-sm text-gray-600">
                <Link to={PRACTICE_PATH[step.stepId]} className="text-indigo-700 underline font-medium">Start {step.title}</Link>
                {' '}whenever you are ready.
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};

export default CoreEvaluationCard;
