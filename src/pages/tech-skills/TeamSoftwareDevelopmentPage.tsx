// src/pages/tech-skills/TeamSoftwareDevelopmentPage.tsx
//
// Team Software Development — real peer GitHub collaboration.
// Fills a confirmed gap: every other GitHub integration on the platform
// (AI Workflow Dev, Web Dev, Full-Stack Dev, via GitHubPanel.tsx) is solo —
// one learner pushes straight to their own repo's main branch. Here, two
// learners pair up, and one opens a real branch + pull request while the
// other reviews (GitHub's own Reviews API, which blocks self-approval) and
// merges it.
//
// Conceptual teaching leans on GitHub's own official guides (linked from
// inside GitHubTeamPanel) rather than original long-form content — the
// real gap this page fills is the hands-on paired practice itself.
//
// Progress: generic `dashboard` row (activity = TEAM_DEV_ACTIVITY), using
// the existing progress_status enum + rubric_scores jsonb — no new
// dashboard columns needed for this.

import React, { useEffect, useState, useCallback } from 'react';
import Navbar from '../../components/layout/Navbar';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../hooks/useAuth';
import GitHubTeamPanel from '../../components/GitHubTeamPanel';
import { Users, GitPullRequest, ShieldCheck, GitBranch } from 'lucide-react';

const TEAM_DEV_ACTIVITY = 'team_software_development';

const TeamSoftwareDevelopmentPage: React.FC = () => {
  const { user } = useAuth();
  const [dashboardRowId, setDashboardRowId] = useState<string | null>(null);

  // Mark "started" the first time this learner opens the page; the panel's
  // own GitHubTeamPanel tells us (via its realtime-synced project row) when
  // a merge happens, which GitHubTeamPanel reports back to us here.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('dashboard')
        .select('id').eq('user_id', user.id).eq('activity', TEAM_DEV_ACTIVITY).limit(1).maybeSingle();
      if (cancelled) return;
      if (data) { setDashboardRowId(data.id); return; }
      const { data: inserted } = await supabase.from('dashboard')
        .insert({ user_id: user.id, activity: TEAM_DEV_ACTIVITY, progress: 'started' })
        .select('id').single();
      if (!cancelled && inserted) setDashboardRowId(inserted.id);
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  const handleMerged = useCallback(async (projectId: string) => {
    if (!dashboardRowId) return;
    await supabase.from('dashboard').update({
      progress: 'completed',
      rubric_scores: { team_dev_project_id: projectId },
    }).eq('id', dashboardRowId);
  }, [dashboardRowId]);

  return (
    <div className="min-h-screen" style={{ background: '#0d1117' }}>
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-2">
          <Users size={28} className="text-purple-400" />
          <h1 className="text-2xl font-bold text-white">Team Software Development</h1>
        </div>
        <p className="text-sm text-gray-400 mb-6 max-w-2xl">
          Real software teams don't push straight to the main branch — they work on a branch, open a pull
          request, and have someone else review it before it merges. Pair up with a partner and do that for
          real, on a real GitHub repository.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
          {[
            { icon: GitBranch, label: 'Branch', text: 'Work happens on its own branch, not main.' },
            { icon: GitPullRequest, label: 'Pull Request', text: 'Propose the change for your partner to review.' },
            { icon: ShieldCheck, label: 'Review & Merge', text: 'A second person checks it before it ships.' },
          ].map(({ icon: Icon, label, text }) => (
            <div key={label} className="rounded-xl border border-gray-800 p-4 bg-gray-950">
              <Icon size={18} className="text-purple-400 mb-2" />
              <p className="text-xs font-bold text-white mb-1">{label}</p>
              <p className="text-[11px] text-gray-500">{text}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-gray-800 overflow-hidden" style={{ height: '70vh' }}>
          <GitHubTeamPanel sessionName="Team Software Development" onMerged={handleMerged} />
        </div>
      </div>
    </div>
  );
};

export default TeamSoftwareDevelopmentPage;
