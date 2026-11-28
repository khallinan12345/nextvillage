// src/pages/journey/LearningPlan.tsx
//
// Visual, ordered learning plan for one pathway: "first do this, then this,
// then this" instead of a single vague next step, so a learner always knows
// what comes next. Progress is self-reported — a filled circle just means
// the learner said they finished that step (pathway_plan_steps /
// learner_plan_progress, see the migration this ships with).

import { Link } from 'react-router-dom';

export interface PlanStep {
  step_number: number;
  title: string;
  description: string | null;
  next_step_path: string | null;
}

export default function LearningPlan({
  pathwayName,
  steps,
  doneStepNumbers,
  onToggleStep,
}: {
  pathwayName: string;
  steps: PlanStep[];
  doneStepNumbers: Set<number>;
  onToggleStep: (stepNumber: number, done: boolean) => void;
}) {
  if (steps.length === 0) return null;
  const doneCount = steps.filter((s) => doneStepNumbers.has(s.step_number)).length;

  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-emerald-900">Your plan: {pathwayName}</h3>
        <span className="text-xs font-medium text-emerald-700 shrink-0">{doneCount}/{steps.length} done</span>
      </div>
      <div className="flex flex-col">
        {steps.map((s, i) => {
          const done = doneStepNumbers.has(s.step_number);
          const isLast = i === steps.length - 1;
          return (
            <div key={s.step_number} className="flex gap-3">
              <div className="flex flex-col items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleStep(s.step_number, !done)}
                  aria-label={done ? `Mark "${s.title}" not done` : `Mark "${s.title}" done`}
                  className={
                    done
                      ? 'w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold'
                      : 'w-7 h-7 rounded-full border-2 border-emerald-400 bg-white flex items-center justify-center text-xs font-bold text-emerald-700 hover:bg-emerald-100'
                  }
                >
                  {done ? '✓' : s.step_number}
                </button>
                {!isLast && <div className="w-0.5 flex-1 bg-emerald-300 my-1" style={{ minHeight: 16 }} />}
              </div>
              <div className="pb-4 flex-1 min-w-0">
                <p className={done ? 'text-sm font-semibold text-emerald-900 line-through' : 'text-sm font-semibold text-gray-900'}>
                  {s.title}
                </p>
                {s.description && <p className="text-xs text-gray-600 mt-0.5">{s.description}</p>}
                {s.next_step_path && (
                  <Link to={s.next_step_path} className="inline-block mt-1.5 text-xs font-medium text-blue-700 underline">
                    Go →
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
