// src/components/learning/SelfDirectedMeter.tsx
//
// On the Core Path, under the AI Foundations and AI-Ready Skills steps: how many of the learner's
// completed activities were ones they built themselves, against the goal of at least half. It
// reads the same `dashboard` rows the practice pages write, and treats an activity as the
// learner's own when its learning module was created by them (learning_modules.user_id).
//
// This only shows progress. It does not lock the certification; whether it should is Kevin's
// call (see memory nextvillage_guided_start_decisions).

import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { selfDirectedShare, type SelfDirectedShare } from '../../lib/makeItYours';

interface Props {
  userId: string;
  /** dashboard.category_activity values that belong to this step. */
  categories: string[];
  /** Where the learner goes to make their own activity. */
  practicePath: string;
  onGo: (path: string) => void;
}

const SelfDirectedMeter: React.FC<Props> = ({ userId, categories, practicePath, onGo }) => {
  const [share, setShare] = useState<SelfDirectedShare | null>(null);
  const categoryKey = categories.join('|');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: rows } = await supabase
        .from('dashboard')
        .select('learning_module_id, progress')
        .eq('user_id', userId)
        .in('category_activity', categoryKey.split('|'));
      const moduleIds = Array.from(new Set((rows ?? []).map(r => r.learning_module_id).filter(Boolean))) as string[];
      let ownIds: string[] = [];
      if (moduleIds.length > 0) {
        const { data: mods } = await supabase
          .from('learning_modules')
          .select('learning_module_id')
          .eq('user_id', userId)
          .in('learning_module_id', moduleIds);
        ownIds = (mods ?? []).map(m => m.learning_module_id as string);
      }
      if (!cancelled) setShare(selfDirectedShare(rows ?? [], ownIds));
    })();
    return () => { cancelled = true; };
  }, [userId, categoryKey]);

  if (!share) return null;

  const pct = Math.round(share.share * 100);
  return (
    <div data-testid="self-directed-meter" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <Sparkles className="h-4 w-4 text-amber-500" />
        {share.total === 0
          ? 'Aim for at least half of your activities to be ones you make yourself.'
          : `${share.own} of ${share.total} completed activities are your own.`}
      </p>
      {share.total > 0 && (
        <div className="mt-2">
          <div className="relative h-2 w-full max-w-xs overflow-hidden rounded-full bg-amber-100" aria-hidden="true">
            <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
            <div className="absolute inset-y-0 left-1/2 w-px bg-amber-700/60" />
          </div>
          <p className="mt-1 text-xs text-amber-800">
            {share.meetsHalf
              ? 'You have reached the goal: at least half are your own.'
              : 'The goal is at least half. Look for the “Make it yours” cards in the activity list.'}
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={() => onGo(practicePath)}
        className="mt-2 text-xs font-semibold text-amber-900 underline"
      >
        Find a “Make it yours” activity
      </button>
    </div>
  );
};

export default SelfDirectedMeter;
