// src/components/learning/CoreCategoryGrid.tsx
//
// On the Core Path, under AI Foundations and AI-Ready Skills: five categories, two slots each.
// One slot is a ready-made activity, the other is an activity the learner builds themselves.
// A slot is filled by an activity scored Proficient or better (completed; for Skills, started also counts). See src/lib/coreGrid.ts.
//
// This shows progress and links to the right place. It does not lock the certification.

import React, { useEffect, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import {
  buildGridProgress, type GridStep, type GridProgress, type DashboardRow, type ModuleRow,
} from '../../lib/coreGrid';

interface Props {
  userId: string;
  step: GridStep;
  /** The practice page for this step. */
  practicePath: string;
  onGo: (path: string) => void;
}

const CoreCategoryGrid: React.FC<Props> = ({ userId, step, practicePath, onGo }) => {
  const [progress, setProgress] = useState<GridProgress | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: rows } = await supabase
        .from('dashboard')
        .select('learning_module_id, progress, certification_evaluation_score')
        .eq('user_id', userId)
        .in('progress', ['started', 'completed']);
      const dashboardRows = (rows ?? []) as DashboardRow[];
      const ids = Array.from(new Set(dashboardRows.map(r => r.learning_module_id).filter(Boolean))) as string[];
      let modules: ModuleRow[] = [];
      if (ids.length > 0) {
        const { data: mods } = await supabase
          .from('learning_modules')
          .select('learning_module_id, category, sub_category, user_id')
          .in('learning_module_id', ids);
        modules = (mods ?? []) as ModuleRow[];
      }
      if (!cancelled) setProgress(buildGridProgress(step, userId, dashboardRows, modules));
    })();
    return () => { cancelled = true; };
  }, [userId, step]);

  if (!progress) return null;

  return (
    <div data-testid="core-category-grid" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <Sparkles className="h-4 w-4 text-amber-500" />
        Build depth: one ready-made activity and one of your own in each category.
        <span className="ml-auto text-xs font-bold">{progress.filled} of {progress.total}</span>
      </p>
      <table className="mt-2 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-amber-800">
            <th className="py-1 font-semibold">Category</th>
            <th className="py-1 font-semibold">Ready-made</th>
            <th className="py-1 font-semibold">Your own</th>
          </tr>
        </thead>
        <tbody>
          {progress.rows.map(({ category, fixedDone, ownDone }) => (
            <tr key={category.pageId} className="border-t border-amber-100">
              <td className="py-1.5 pr-2 text-gray-800">{category.label}</td>
              <td className="py-1.5">
                {fixedDone ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700" aria-label={`${category.label} ready-made: done`}>
                    <Check className="h-4 w-4" /> Done
                  </span>
                ) : (
                  <button type="button" onClick={() => onGo(practicePath)} className="text-xs font-semibold text-amber-900 underline">
                    Start
                  </button>
                )}
              </td>
              <td className="py-1.5">
                {ownDone ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700" aria-label={`${category.label} your own: done`}>
                    <Check className="h-4 w-4" /> Done
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onGo(`${practicePath}?create=1&category=${category.pageId}`)}
                    className="text-xs font-semibold text-amber-900 underline"
                  >
                    Make it yours
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {progress.complete && (
        <p className="mt-2 text-xs font-semibold text-emerald-800">
          Every slot is filled. Well done.
        </p>
      )}
    </div>
  );
};

export default CoreCategoryGrid;
