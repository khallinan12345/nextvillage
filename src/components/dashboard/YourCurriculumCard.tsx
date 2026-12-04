// src/components/dashboard/YourCurriculumCard.tsx
//
// "As Explore Path is worked on and completed, the recommended curriculum
// for it emerges on this page" — surfaces the same ordered learning plan
// PathwaysExplorerPage builds per shortlisted pathway (pathway_plan_steps /
// learner_plan_progress via LearningPlan, reused rather than re-authored),
// so it stays visible on the Dashboard instead of only living inside that
// one conversation. Empty until a pathway is shortlisted — that's the point:
// this is what Explore Your Path produces, not a generic course list.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListChecks } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import LearningPlan, { type PlanStep } from '../../pages/journey/LearningPlan';

interface ShortlistedPlan {
  pathwayId: string;
  pathwayName: string;
  steps: PlanStep[];
  done: Set<number>;
}

const YourCurriculumCard: React.FC = () => {
  const [loaded, setLoaded] = useState(false);
  const [plans, setPlans] = useState<ShortlistedPlan[]>([]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [{ data: shortlistRows }, { data: catalog }, { data: planStepData }, { data: progressData }] = await Promise.all([
        supabase.from('pathway_shortlist').select('pathway_id').eq('status', 'exploring'),
        supabase.rpc('pathway_catalog'),
        supabase
          .from('pathway_plan_steps')
          .select('pathway_id, step_number, title, description, next_step_path')
          .order('step_number', { ascending: true }),
        supabase.from('learner_plan_progress').select('pathway_id, step_number'),
      ]);
      if (cancelled) return;

      const catalogRows = Array.isArray(catalog) ? catalog : [];
      const shortlistIds = (shortlistRows ?? []).map(r => r.pathway_id as string);

      const stepsByPathway: Record<string, PlanStep[]> = {};
      for (const row of planStepData ?? []) {
        const pid = row.pathway_id as string;
        (stepsByPathway[pid] ??= []).push({
          step_number: row.step_number,
          title: row.title,
          description: row.description,
          next_step_path: row.next_step_path,
        });
      }
      const progressByPathway: Record<string, Set<number>> = {};
      for (const row of progressData ?? []) {
        const pid = row.pathway_id as string;
        (progressByPathway[pid] ??= new Set()).add(row.step_number);
      }

      setPlans(
        shortlistIds
          .filter(id => stepsByPathway[id]?.length)
          .map(id => ({
            pathwayId: id,
            pathwayName: catalogRows.find((p: any) => p.id === id)?.name ?? '',
            steps: stepsByPathway[id],
            done: progressByPathway[id] ?? new Set(),
          }))
      );
      setLoaded(true);
    })();

    return () => { cancelled = true; };
  }, []);

  async function toggleStep(pathwayId: string, stepNumber: number, done: boolean) {
    setPlans(prev => prev.map(p => {
      if (p.pathwayId !== pathwayId) return p;
      const next = new Set(p.done);
      if (done) next.add(stepNumber); else next.delete(stepNumber);
      return { ...p, done: next };
    }));
    const { error } = await supabase.rpc('mark_plan_step', {
      p_pathway_id: pathwayId,
      p_step_number: stepNumber,
      p_done: done,
    });
    if (error) {
      setPlans(prev => prev.map(p => {
        if (p.pathwayId !== pathwayId) return p;
        const next = new Set(p.done);
        if (done) next.delete(stepNumber); else next.add(stepNumber);
        return { ...p, done: next };
      }));
    }
  }

  if (!loaded) return null;

  return (
    <div>
      <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500 mb-3 flex items-center gap-1.5">
        <ListChecks size={15} className="text-emerald-600" />
        Your Curriculum
      </h2>
      {plans.length === 0 ? (
        <div className="bg-white rounded-xl shadow-xs border border-gray-200 px-5 py-4">
          <p className="text-sm text-gray-600">
            Once you've worked through{' '}
            <Link to="/pathways" className="text-indigo-700 underline font-medium">Explore Your Path</Link>
            , your recommended curriculum appears here — the specific steps built to carry you toward the career and life you're aiming for.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-gray-500">
            Built from what you shared in Explore Your Path — each step here is aimed at the professional goals you're working toward.
          </p>
          {plans.map(p => (
            <LearningPlan
              key={p.pathwayId}
              pathwayName={p.pathwayName}
              steps={p.steps}
              doneStepNumbers={p.done}
              onToggleStep={(stepNumber, done) => void toggleStep(p.pathwayId, stepNumber, done)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default YourCurriculumCard;
