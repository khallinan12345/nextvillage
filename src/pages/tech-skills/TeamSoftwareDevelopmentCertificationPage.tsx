// src/pages/tech-skills/TeamSoftwareDevelopmentCertificationPage.tsx
//
// Team Software Development Certification
// Assesses whether a student can collaborate on real code the way a real
// software team does — branch, pull request, a genuine second-person
// review (GitHub's own Reviews API, which blocks self-approval), and
// merge — and explain why that process exists.
//
// TeamSoftwareDevelopmentPage.tsx itself only requires one real merge,
// with no written reflection, rubric, evaluation, or certificate (a bare
// "progress: completed" flag) — this certification reuses the SAME real
// mechanic (GitHubTeamPanel, the shared component that does the actual
// branch/PR/review/merge work against a real GitHub repo) directly, since
// there's no AI persona to role-play with here, and pairs it with a
// written portfolio about the collaboration itself.
//
// Portfolio structure (two parts):
//   WRITTEN — collaboration approach, a review & feedback reflection on
//             the ACTUAL pull request, and a reflection on why direct-to-
//             main pushes are risky
//   MERGE   — one real completed merge via GitHubTeamPanel (same component
//             the pathway page uses), verified against team_dev_projects
//
// Evaluation: 5 rubric dimensions, 0-3 each. Proficient (≥2) on all = certified.
//
// Dashboard columns (new):
//   team_dev_cert_session_id  text
//   team_dev_cert_portfolio   jsonb  — written sections + merged project snapshot
//   team_dev_cert_evaluation  jsonb  — per-criterion scores
//
// Activity stored as: 'Team Software Development Certification'
// Route: /certifications/team-software-development

import React, { useState, useCallback } from 'react';
import Navbar from '../../components/layout/Navbar';
import { supabase } from '../../lib/supabaseClient';
import { chatJSON } from '../../lib/chatClient';
import { useAuth } from '../../hooks/useAuth';
import GitHubTeamPanel from '../../components/GitHubTeamPanel';
import { saveEvaluation } from '../../lib/evaluations';
import { useBranding } from '../../lib/useBranding';
import { generateCertificatePdf } from '../../lib/certificatePdf';
import {
  Users, Award, Trophy, Loader2, Download, AlertCircle,
  Star, CheckCircle, ArrowRight, RefreshCw, PenLine, Lightbulb,
  Sparkles, GitPullRequest, ExternalLink,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssessmentScore {
  assessment_name: string;
  score: number | null;
  evidence: string | null;
}

interface MergedProjectSnapshot {
  projectId: string;
  repoFullName: string | null;
  prNumber: number | null;
  prUrl: string | null;
}

interface TeamDevPortfolio {
  collaborationApproach: string;
  reviewReflection: string;
  whyNotMainReflection: string;
  mergedProject: MergedProjectSnapshot | null;
}

type ViewMode = 'overview' | 'build' | 'results' | 'certificate';
type BuildTab = 'written' | 'merge';

// ─── Constants ────────────────────────────────────────────────────────────────

const CERT_NAME     = 'Team Software Development';
const CERT_ACTIVITY = 'Team Software Development Certification';
const makeId        = () => crypto.randomUUID();

const EMPTY_PORTFOLIO: TeamDevPortfolio = {
  collaborationApproach: '',
  reviewReflection: '',
  whyNotMainReflection: '',
  mergedProject: null,
};

const WRITTEN_SECTIONS = [
  {
    key: 'collaborationApproach' as const,
    label: '1. Your Collaboration Approach',
    icon: <Users size={13} />,
    colour: 'border-hair bg-amber-500/5',
    placeholder: 'How do you and your partner decide who authors a change versus who reviews it? What should a good pull request description include so your partner can actually review it, instead of just clicking approve? Write at least 3–4 sentences.',
    tip: 'A reviewable pull request explains WHAT changed and WHY — not just what the diff shows. A reviewer who has to guess the intent can only check syntax, not whether the change is actually right.',
    rows: 4,
  },
  {
    key: 'reviewReflection' as const,
    label: '2. Review & Feedback Reflection',
    icon: <GitPullRequest size={13} />,
    colour: 'border-hair bg-blue-500/5',
    placeholder: 'Describe the ACTUAL review on your pull request below. What did your partner check or comment on? Did you make any change in response? If they approved with no changes requested, what specifically did they check to be confident approving it?',
    tip: 'Name something real and specific from your own pull request — a comment, a question your partner asked, or a specific thing they said they checked.',
    rows: 5,
  },
  {
    key: 'whyNotMainReflection' as const,
    label: '3. Why Not Push to Main?',
    icon: <Lightbulb size={13} />,
    colour: 'border-hair bg-green-500/5',
    placeholder: 'In your own words, what real risk does pushing straight to a shared main branch create that a branch + pull request + review process prevents? Give a concrete example of something that could go wrong without this process.',
    tip: 'Think about what happens when two people change the same file at once, or when a mistake ships with nobody else having seen it first.',
    rows: 4,
  },
];

const RUBRIC_DIMENSIONS = [
  {
    id: 'planning',
    label: 'Collaboration Approach',
    desc: 'Clear understanding of how to split author/reviewer roles and what makes a pull request reviewable',
  },
  {
    id: 'content',
    label: 'Real Review Evidence',
    desc: 'The review reflection describes something specific and real from the actual pull request, not a generic description',
  },
  {
    id: 'technical',
    label: 'Technical Execution',
    desc: 'A real branch, pull request, second-person review, and merge were completed on an actual GitHub repository',
  },
  {
    id: 'iteration',
    label: 'Process Understanding',
    desc: 'Clearly explains a concrete real risk of direct-to-main pushes that the branch/PR/review process prevents',
  },
  {
    id: 'communication',
    label: 'Communication',
    desc: 'Written reflections are clear, specific, and easy to follow',
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const scoreLabel = (s: number | null) => {
  if (s === null) return { text: 'Not assessed', color: 'text-muted',    bg: 'bg-gray-100',    border: 'border-gray-300'    };
  if (s === 3)    return { text: 'Advanced',     color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-hair' };
  if (s === 2)    return { text: 'Proficient',   color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-hair'    };
  if (s === 1)    return { text: 'Emerging',     color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-hair'   };
  return               { text: 'No Evidence',  color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-hair'     };
};

const writtenFilled = (p: TeamDevPortfolio) =>
  [p.collaborationApproach, p.reviewReflection, p.whyNotMainReflection].filter(v => v.trim().length > 30).length;

const mergeReady = (p: TeamDevPortfolio) => !!p.mergedProject;

const portfolioReady = (p: TeamDevPortfolio) =>
  writtenFilled(p) === 3 && mergeReady(p);

// ─── Score Ring ───────────────────────────────────────────────────────────────

const ScoreRing: React.FC<{ score: number | null }> = ({ score }) => {
  const pct = score === null ? 0 : (score / 3) * 100;
  const col = score === null ? '#6B7280' : score === 3 ? '#10B981' : score === 2 ? '#3B82F6' : score === 1 ? '#F59E0B' : '#EF4444';
  const r = 16; const circ = 2 * Math.PI * r;
  return (
    <div className="relative flex-shrink-0" style={{ width: 44, height: 44 }}>
      <svg width={44} height={44} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={22} cy={22} r={r} fill="none" stroke="#374151" strokeWidth={4} />
        <circle cx={22} cy={22} r={r} fill="none" stroke={col} strokeWidth={4}
          strokeDasharray={circ} strokeDashoffset={circ - (pct / 100) * circ}
          strokeLinecap="round" style={{ transition: 'stroke-dashoffset 0.5s ease' }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-bold" style={{ color: col }}>
        {score === null ? '?' : `${score}/3`}
      </span>
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const TeamSoftwareDevelopmentCertificationPage: React.FC = () => {
  const { user } = useAuth();
  const branding = useBranding();

  const [view, setView]                         = useState<ViewMode>('overview');
  const [buildTab, setBuildTab]                 = useState<BuildTab>('written');
  const [portfolio, setPortfolio]               = useState<TeamDevPortfolio>(EMPTY_PORTFOLIO);
  const [assessmentScores, setAssessmentScores] = useState<AssessmentScore[]>([]);
  const [sessionId]                             = useState(() => makeId());
  const [certName, setCertName]                 = useState('');
  const [isEvaluating, setIsEvaluating]         = useState(false);
  const [isGenCert, setIsGenCert]               = useState(false);
  const [evalError, setEvalError]               = useState('');
  const [dashboardRowId, setDashboardRowId]     = useState<string | null>(null);

  const allProficient = assessmentScores.length === RUBRIC_DIMENSIONS.length &&
    assessmentScores.every(s => s.score !== null && s.score >= 2);

  const overallScore = assessmentScores.length > 0
    ? assessmentScores.reduce((s, a) => s + (a.score ?? 0), 0) / assessmentScores.length
    : null;

  // ── Dashboard ────────────────────────────────────────────────────────────────

  const saveToDashboard = useCallback(async (port: TeamDevPortfolio, scores: AssessmentScore[] = []) => {
    if (!user?.id) return;
    const payload = {
      user_id:                  user.id,
      activity:                 CERT_ACTIVITY,
      category_activity:        'Tech Skills',
      team_dev_cert_session_id: sessionId,
      team_dev_cert_portfolio:  port,
      team_dev_cert_evaluation: scores,
      progress:                 allProficient ? 'completed' : 'started',
      updated_at:                new Date().toISOString(),
    };
    if (dashboardRowId) {
      await supabase.from('dashboard').update(payload).eq('id', dashboardRowId);
    } else {
      const { data } = await supabase.from('dashboard')
        .insert({ ...payload, created_at: new Date().toISOString() })
        .select('id').single();
      if (data?.id) setDashboardRowId(data.id);
    }
  }, [user?.id, sessionId, dashboardRowId, allProficient]);

  // ── Written ──────────────────────────────────────────────────────────────────

  const setWritten = (key: 'collaborationApproach' | 'reviewReflection' | 'whyNotMainReflection', value: string) =>
    setPortfolio(prev => ({ ...prev, [key]: value }));

  // ── Real merge, via the shared GitHubTeamPanel component ───────────────────

  const handleMerged = useCallback(async (projectId: string) => {
    const { data } = await supabase
      .from('team_dev_projects')
      .select('repo_full_name, current_pr_number, current_pr_url')
      .eq('id', projectId)
      .maybeSingle();
    const snapshot: MergedProjectSnapshot = {
      projectId,
      repoFullName: data?.repo_full_name ?? null,
      prNumber: data?.current_pr_number ?? null,
      prUrl: data?.current_pr_url ?? null,
    };
    setPortfolio(prev => {
      const updated = { ...prev, mergedProject: snapshot };
      saveToDashboard(updated);
      return updated;
    });
  }, [saveToDashboard]);

  // ── Evaluation ───────────────────────────────────────────────────────────────

  const handleEvaluate = async () => {
    if (isEvaluating || !portfolioReady(portfolio)) return;
    setIsEvaluating(true); setEvalError('');
    try {
      const prompt = `You are evaluating a student's Team Software Development Certification portfolio from the ${branding.institutionName}.

The student's task: collaborate on real code the way a real software team does — branch, pull request, a genuine second-person review, and merge — on an actual GitHub repository with a real partner, then explain their understanding of the process.

=== WRITTEN COMPONENTS ===

COLLABORATION APPROACH:
${portfolio.collaborationApproach}

REVIEW & FEEDBACK REFLECTION:
${portfolio.reviewReflection}

WHY NOT PUSH TO MAIN:
${portfolio.whyNotMainReflection}

=== VERIFIED MERGE ===
Repository: ${portfolio.mergedProject?.repoFullName ?? 'unknown'}
Pull request: #${portfolio.mergedProject?.prNumber ?? '?'} — ${portfolio.mergedProject?.prUrl ?? 'no URL recorded'}
(This merge was verified directly against the real GitHub collaboration record — a merge exists.)

=== EVALUATION INSTRUCTIONS ===

Score the student on 5 dimensions (0–3 each) based on the written components (the merge itself is already verified as real — score dimension 3 "technical" as at least 2 if a merge is present, since that bar requires a genuine second-person approval GitHub itself enforces):

1. Collaboration Approach (planning)
   0 = No real understanding of author/reviewer role split or what makes a PR reviewable
   1 = Some understanding but generic, not specific about what a good PR description needs
   2 = Clear, specific understanding of role split and what makes a pull request genuinely reviewable
   3 = Exceptionally thoughtful about collaboration mechanics beyond the basics

2. Real Review Evidence (content)
   0 = Review reflection is generic or could describe any PR — no real specifics
   1 = Some specifics but thin or possibly invented
   2 = Describes something specific and plausible from the actual pull request — a real comment, question, or specific check
   3 = Exceptionally concrete and specific account of the real review exchange

3. Technical Execution (technical)
   2 (minimum, since a verified merge is present) — raise to 3 only if the written reflection shows the student clearly understood what the technical process actually accomplished
   0-1 should NOT be given since a real merge was already verified

4. Process Understanding (iteration)
   0 = No real risk identified, or the stated risk doesn't make sense
   1 = A risk is named but vague or not clearly tied to the branch/PR/review process
   2 = Clearly explains a concrete, real risk (e.g. conflicting changes, an unreviewed mistake shipping) that the process prevents
   3 = Exceptionally clear, concrete example showing deep understanding of why the process exists

5. Communication (communication)
   0 = Written sections are vague, very short, or hard to follow
   1 = Mostly clear but lacking specifics
   2 = Clear, specific writing throughout
   3 = Exceptionally clear and well-reasoned writing

Return valid JSON only (no markdown, no code fences):
{
  "scores": {
    "planning": 0-3,
    "content": 0-3,
    "technical": 0-3,
    "iteration": 0-3,
    "communication": 0-3
  },
  "evidence": {
    "planning": "specific quote or observation from portfolio",
    "content": "specific quote or observation",
    "technical": "specific quote or observation",
    "iteration": "specific quote or observation",
    "communication": "specific quote or observation"
  },
  "overall_score": 0.0-3.0,
  "can_advance": true or false,
  "summary": "2-3 sentences of specific, warm encouragement citing actual things the student did well",
  "main_growth_area": "1-2 sentences on the clearest area for improvement with a specific suggestion"
}`;

      const result = await chatJSON({ page: 'TeamSoftwareDevelopmentCertificationPage',
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert evaluator of software collaboration and code review process skills. Be specific. Always cite actual evidence from the portfolio.',
        max_tokens: 900, temperature: 0.2,
      });

      if (!result?.scores) throw new Error('Invalid evaluation response');

      const scores: AssessmentScore[] = RUBRIC_DIMENSIONS.map(dim => ({
        assessment_name: dim.label,
        score:    result.scores[dim.id]    ?? null,
        evidence: result.evidence?.[dim.id] ?? null,
      }));

      setAssessmentScores(scores);
      await saveToDashboard(portfolio, scores);

      if (dashboardRowId && user?.id) {
        saveEvaluation(user.id, {
          dashboardId: dashboardRowId,
          activityType: 'team_software_development_certification',
          overallScore: result.overall_score ?? 0,
          maxScore: 3,
          evidence: result.summary,
          criteria: scores.map((s, i) => ({
            key: `${s.assessment_name}-${i}`,
            label: s.assessment_name,
            score: s.score ?? 0,
            evidence: s.evidence ?? undefined,
          })),
        }).catch(err => console.warn('[Evaluation] Dual-write to evaluations table failed:', err));
      }

      setView('results');
    } catch (err: any) {
      setEvalError('Evaluation failed. Please check your portfolio is complete and try again.');
      console.error(err);
    } finally {
      setIsEvaluating(false);
    }
  };

  // ── Certificate ──────────────────────────────────────────────────────────────

  const generateCertificate = async () => {
    if (!certName.trim() || !allProficient) return;
    setIsGenCert(true);
    try {
      await generateCertificatePdf({
        recipientName: certName,
        title: CERT_NAME,
        description: 'Has demonstrated the ability to collaborate on real code the way a real software team does — branch, pull request, genuine second-person review, and merge — with a clear understanding of why that process matters.',
        assessmentScores,
        branding,
        theme: 'purple',
        idPrefix: 'TEAM',
        filenameSuffix: 'TeamSoftwareDevelopment',
      });
    } catch {
      alert('Certificate generation failed. Please try again.');
    } finally {
      setIsGenCert(false);
    }
  };

  // ─── Overview ─────────────────────────────────────────────────────────────────

  if (view === 'overview') {
    const wFilled = writtenFilled(portfolio);
    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <Navbar />
        <main className="flex-1 overflow-y-auto relative z-10">
          <div className="max-w-2xl mx-auto px-6 py-8 stack-y-5">
            <div className="p-6 bg-surface border border-hair rounded-2xl text-center stack-y-2">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-accent hover:bg-accent/90 flex items-center justify-center">
                <Users size={32} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-ink">Team Software Development Certification</h1>
              <p className="text-sm text-muted">Tech Skills Track · {branding.institutionName}</p>
              <p className="text-sm text-body leading-relaxed max-w-md mx-auto">
                Prove you can collaborate on real code the way a real software team does — branch, pull request, genuine second-person review, and merge — and explain why that process matters.
              </p>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-4">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">What you need to complete</h2>
              <div className="stack-y-3">
                {[
                  { icon: <PenLine size={16} />, colour: 'text-accent', title: 'Written Portfolio (3 sections)',
                    desc: 'Your collaboration approach, a review & feedback reflection on your actual pull request, and a why-not-main reflection.',
                    done: wFilled === 3, progress: `${wFilled}/3 completed` },
                  { icon: <GitPullRequest size={16} />, colour: 'text-blue-400', title: 'A Real Merged Pull Request',
                    desc: 'Pair up with a partner, branch, open a pull request, have them review and merge it on a real GitHub repository.',
                    done: mergeReady(portfolio), progress: portfolio.mergedProject ? `Merged: ${portfolio.mergedProject.repoFullName ?? portfolio.mergedProject.projectId}` : 'Not yet merged' },
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-paper">
                    <div className={`flex-shrink-0 mt-0.5 ${item.colour}`}>{item.icon}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-ink">{item.title}</p>
                        {item.done && <CheckCircle size={14} className="text-accent flex-shrink-0" />}
                      </div>
                      <p className="text-xs text-muted mt-0.5 leading-relaxed">{item.desc}</p>
                      <p className={`text-xs font-semibold mt-1 ${item.done ? 'text-accent' : 'text-muted'}`}>{item.progress}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-3">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">You'll be assessed on</h2>
              <div className="stack-y-2">
                {RUBRIC_DIMENSIONS.map(d => (
                  <div key={d.id} className="flex items-start gap-2 text-sm">
                    <Sparkles size={12} className="text-accent flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-body">{d.label}</span>
                      <span className="text-muted"> — {d.desc}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted pt-1">Proficient (2/3) or above on all five dimensions required for certification.</p>
            </div>

            <div className="flex gap-3">
              <button onClick={() => setView('build')}
                className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-accent hover:bg-accent/90 text-white font-bold rounded-xl transition-all">
                {portfolioReady(portfolio) ? 'Continue Portfolio' : 'Build Portfolio'} <ArrowRight size={16} />
              </button>
              {portfolioReady(portfolio) && (
                <button onClick={handleEvaluate} disabled={isEvaluating}
                  className="flex items-center gap-2 px-5 py-3.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white font-bold rounded-xl transition-colors">
                  {isEvaluating ? <Loader2 size={16} className="animate-spin" /> : <Star size={16} />} Evaluate
                </button>
              )}
            </div>

            {assessmentScores.length > 0 && (
              <button onClick={() => setView('results')}
                className="w-full py-2 text-xs text-accent hover:text-muted transition-colors underline">
                View previous evaluation results →
              </button>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ─── Build ────────────────────────────────────────────────────────────────────

  if (view === 'build') {
    const wFilled = writtenFilled(portfolio);
    const mReady  = mergeReady(portfolio);
    const ready   = portfolioReady(portfolio);

    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <Navbar />
        <main className="flex-1 overflow-y-auto relative z-10">
          <div className="max-w-3xl mx-auto px-6 py-6 stack-y-4">

            <div className="flex items-center justify-between">
              <button onClick={() => setView('overview')} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink transition-colors">← Overview</button>
              <div className="flex items-center gap-3 text-xs text-muted">
                <span className={wFilled === 3 ? 'text-accent font-semibold' : ''}>Written {wFilled}/3</span>
                <span>·</span>
                <span className={mReady ? 'text-accent font-semibold' : ''}>Merge {mReady ? 'verified' : 'needed'}</span>
                {ready && <CheckCircle size={13} className="text-accent" />}
              </div>
            </div>

            <div className="flex gap-1 p-1 bg-paper rounded-xl max-w-md">
              {(['written', 'merge'] as BuildTab[]).map(tab => (
                <button key={tab} onClick={() => setBuildTab(tab)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${buildTab === tab ? 'bg-accent text-white' : 'text-muted hover:text-body'}`}>
                  {tab === 'written' ? `Written Portfolio (${wFilled}/3)` : 'Branch, PR & Merge'}
                </button>
              ))}
            </div>

            {buildTab === 'written' && (
              <div className="stack-y-4">
                {WRITTEN_SECTIONS.map(sec => {
                  const val  = portfolio[sec.key];
                  const done = val.trim().length > 30;
                  return (
                    <div key={sec.key} className={`rounded-2xl border ${sec.colour} p-5 stack-y-3`}>
                      <div className="flex items-center gap-2">
                        <span className="text-muted">{sec.icon}</span>
                        <h3 className="text-sm font-bold text-ink flex-1">{sec.label}</h3>
                        {done && <CheckCircle size={14} className="text-accent flex-shrink-0" />}
                      </div>
                      <div className="flex items-start gap-2 p-3 bg-amber-500/10 border border-hair rounded-xl">
                        <Lightbulb size={12} className="text-amber-400 flex-shrink-0 mt-0.5" />
                        <p className="text-xs text-amber-300">{sec.tip}</p>
                      </div>
                      <textarea value={val} onChange={e => setWritten(sec.key, e.target.value)}
                        rows={sec.rows} placeholder={sec.placeholder}
                        className="w-full bg-card border border-hair rounded-xl px-4 py-3 text-sm text-body placeholder-muted outline-hidden focus:border-accent resize-none leading-relaxed"
                      />
                      <p className="text-right text-xs text-muted">{val.length} characters</p>
                    </div>
                  );
                })}
                <button onClick={() => setBuildTab('merge')}
                  className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                  Next: Branch, PR & Merge <ArrowRight size={14} />
                </button>
              </div>
            )}

            {buildTab === 'merge' && (
              <div className="stack-y-4">
                {portfolio.mergedProject ? (
                  <div className="flex items-start gap-3 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl">
                    <CheckCircle size={18} className="text-emerald-400 flex-shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-ink">Merge verified</p>
                      <p className="text-xs text-muted mt-0.5">{portfolio.mergedProject.repoFullName ?? 'Repository on record'}</p>
                      {portfolio.mergedProject.prUrl && (
                        <a href={portfolio.mergedProject.prUrl} target="_blank" rel="noreferrer"
                          className="text-xs text-accent hover:underline flex items-center gap-1 mt-1">
                          View pull request #{portfolio.mergedProject.prNumber} <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted">
                    Pair up with a partner below, push a branch, open a pull request, and have your partner review and merge it. This panel is the same one the Team Software Development pathway uses — it works against a real GitHub repository.
                  </p>
                )}

                <div className="rounded-2xl border border-hair overflow-hidden" style={{ height: '70vh' }}>
                  <GitHubTeamPanel sessionName="Team Software Development Certification" onMerged={handleMerged} />
                </div>

                {mReady && (
                  <button onClick={() => setBuildTab('written')}
                    className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                    Back to your written reflections <ArrowRight size={14} />
                  </button>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ─── Results ──────────────────────────────────────────────────────────────────

  if (view === 'results') {
    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <Navbar />
        <main className="flex-1 overflow-y-auto relative z-10">
          <div className="max-w-2xl mx-auto px-6 py-8 stack-y-5">
            <button onClick={() => setView('overview')} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink transition-colors">← Overview</button>

            <div className="p-6 bg-surface border border-hair rounded-2xl text-center stack-y-2">
              <div className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${allProficient ? 'bg-emerald-500' : 'bg-amber-500'}`}>
                {allProficient ? <Trophy size={32} className="text-white" /> : <AlertCircle size={32} className="text-white" />}
              </div>
              <h1 className="text-xl font-bold text-ink">
                {allProficient ? 'Certification Earned!' : 'Keep Building'}
              </h1>
              <p className="text-sm text-muted">
                Overall score: {overallScore !== null ? overallScore.toFixed(1) : '—'}/3
              </p>
            </div>

            <div className="stack-y-3">
              {assessmentScores.map((s, i) => {
                const label = scoreLabel(s.score);
                return (
                  <div key={i} className="flex items-center gap-4 p-4 bg-card border border-hair rounded-2xl">
                    <ScoreRing score={s.score} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-ink">{s.assessment_name}</p>
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${label.bg} ${label.color}`}>{label.text}</span>
                      </div>
                      {s.evidence && <p className="text-xs text-muted mt-1 leading-relaxed">{s.evidence}</p>}
                    </div>
                  </div>
                );
              })}
            </div>

            {evalError && <p className="text-sm text-red-400">{evalError}</p>}

            <div className="flex gap-3">
              {allProficient ? (
                <button onClick={() => setView('certificate')}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-accent hover:bg-accent/90 text-white font-bold rounded-xl transition-all">
                  <Award size={16} /> Get Your Certificate
                </button>
              ) : (
                <button onClick={() => setView('build')}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-accent hover:bg-accent/90 text-white font-bold rounded-xl transition-all">
                  Revise & Try Again <RefreshCw size={16} />
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ─── Certificate ──────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-paper flex flex-col">
      <Navbar />
      <main className="flex-1 overflow-y-auto relative z-10">
        <div className="max-w-2xl mx-auto px-6 py-8 stack-y-5">
          <button onClick={() => setView('results')} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink transition-colors">← Results</button>

          <div className="p-8 bg-surface border border-hair rounded-2xl text-center stack-y-4">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-purple-500 flex items-center justify-center">
              <Award size={40} className="text-white" />
            </div>
            <h1 className="text-xl font-bold text-ink">{CERT_NAME} Certification</h1>
            <p className="text-sm text-muted">Enter your name as it should appear on the certificate.</p>
            <input value={certName} onChange={e => setCertName(e.target.value)}
              placeholder="Your full name" maxLength={80}
              className="w-full max-w-sm mx-auto bg-paper border border-hair rounded-xl px-4 py-3 text-sm text-center text-ink placeholder-muted outline-hidden focus:border-accent"
            />
            <button onClick={generateCertificate} disabled={!certName.trim() || isGenCert}
              className="flex items-center justify-center gap-2 mx-auto px-6 py-3 rounded-xl bg-accent hover:bg-accent/90 disabled:opacity-40 text-white font-bold transition-colors">
              {isGenCert ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              {isGenCert ? 'Generating…' : 'Download Certificate'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default TeamSoftwareDevelopmentCertificationPage;
