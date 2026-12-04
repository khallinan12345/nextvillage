// src/pages/tech-skills/AIVideoStudioCertificationPage.tsx
//
// AI Video Studio Certification
// Assesses whether a student can combine real video/audio elements into a
// coherent short video — pacing clips, voiceover, and text overlays on
// purpose — and explain their editing decisions.
//
// Like Document Studio, AI Video Studio's own pathway (VideoStudioPage.tsx)
// is a manual timeline editor, not a chat-driven generator — there is no
// "describe it and Claude builds it" mechanic to re-host inside a cert
// page. So this certification instead verifies a REAL saved project from
// that editor (video_studio_projects, the same table the pathway page
// itself reads/writes) against a minimum structural bar, then pairs it
// with a written editing-rationale portfolio.
//
// Portfolio structure (two parts):
//   WRITTEN  — editing approach, a design rationale for the chosen
//              project, and a revision reflection
//   PROJECT  — one of the student's own saved AI Video Studio projects,
//              picked from video_studio_projects, meeting a minimum bar:
//              multiple combined elements (2+ clips, or a clip plus
//              voiceover) and at least one text overlay
//
// Evaluation: 5 rubric dimensions, 0-3 each. Proficient (≥2) on all = certified.
//
// Dashboard columns (new):
//   ai_video_studio_cert_session_id  text
//   ai_video_studio_cert_portfolio   jsonb  — written sections + chosen project snapshot
//   ai_video_studio_cert_evaluation  jsonb  — per-criterion scores
//
// Activity stored as: 'AI Video Studio Certification'
// Route: /certifications/ai-video-studio

import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../components/layout/Navbar';
import { supabase } from '../../lib/supabaseClient';
import { chatJSON } from '../../lib/chatClient';
import { useAuth } from '../../hooks/useAuth';
import { saveEvaluation } from '../../lib/evaluations';
import { useBranding } from '../../lib/useBranding';
import { generateCertificatePdf } from '../../lib/certificatePdf';
import {
  Film, Award, Trophy, Loader2, Download, AlertCircle,
  Star, CheckCircle, ArrowRight, RefreshCw, PenLine, Lightbulb,
  Sparkles, FolderOpen, Type, Mic, Music, ExternalLink,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssessmentScore {
  assessment_name: string;
  score: number | null;
  evidence: string | null;
}

interface VideoProjectData {
  clips: { id: string; name: string; timelineStart: number; trimStart: number; trimEnd: number }[];
  audioTrack: { id: string; name: string; volume: number; loop: boolean } | null;
  voiceSegs: { id: string; name: string; duration: number }[];
  overlays: { id: string; text: string; duration: number }[];
  videoName: string;
}

interface SavedProject {
  id: string;
  name: string;
  created_at: string;
  project_data: VideoProjectData | null;
}

interface ProjectStats {
  clipCount: number;
  hasAudioTrack: boolean;
  voiceSegCount: number;
  overlayCount: number;
  combinesMultipleElements: boolean;
}

interface AIVideoStudioPortfolio {
  editingApproach: string;
  designRationale: string;
  revisionReflection: string;
  chosenProjectId: string | null;
  chosenProjectName: string | null;
  chosenProjectStats: ProjectStats | null;
}

type ViewMode = 'overview' | 'build' | 'results' | 'certificate';
type BuildTab = 'written' | 'project';

// ─── Constants ────────────────────────────────────────────────────────────────

const CERT_NAME     = 'AI Video Studio';
const CERT_ACTIVITY = 'AI Video Studio Certification';
const makeId        = () => crypto.randomUUID();

const EMPTY_PORTFOLIO: AIVideoStudioPortfolio = {
  editingApproach: '',
  designRationale: '',
  revisionReflection: '',
  chosenProjectId: null,
  chosenProjectName: null,
  chosenProjectStats: null,
};

const WRITTEN_SECTIONS = [
  {
    key: 'editingApproach' as const,
    label: '1. Your Editing Approach',
    icon: <Film size={13} />,
    colour: 'border-hair bg-amber-500/5',
    placeholder: 'Describe how you decide pacing and structure when combining clips, voiceover, background audio, and text overlays for a short video. What comes first — the voiceover, the clips, or the overlays — and why? Write at least 3–4 sentences.',
    tip: 'A well-paced video usually starts from what the viewer needs to hear or read first, then the visuals are timed to support that, not the other way around.',
    rows: 4,
  },
  {
    key: 'designRationale' as const,
    label: '2. Design Rationale (for your saved video)',
    icon: <PenLine size={13} />,
    colour: 'border-hair bg-blue-500/5',
    placeholder: 'Describe the video you built in AI Video Studio: what is it for, and who is the audience? Why did you choose this combination of clips, voiceover/audio, and text overlays? Where does a text overlay reinforce something the audio doesn\'t say clearly enough?',
    tip: 'Name specifics — the actual clips, the actual voiceover or background audio choice, the actual overlay timing — and say why each one serves the video\'s purpose.',
    rows: 5,
  },
  {
    key: 'revisionReflection' as const,
    label: '3. Revision & Iteration',
    icon: <RefreshCw size={13} />,
    colour: 'border-hair bg-green-500/5',
    placeholder: 'Looking at your saved video now, what would you still change if you had more time — a pacing fix, a different overlay placement, a volume balance issue? Be specific about what and why.',
    tip: 'A real revision names something specific that is still imperfect — not just "it could be better."',
    rows: 4,
  },
];

const RUBRIC_DIMENSIONS = [
  {
    id: 'planning',
    label: 'Structure & Pacing Planning',
    desc: 'The combination of clips, audio, and overlays is chosen on purpose, with a clear reason for the pacing',
  },
  {
    id: 'content',
    label: 'Content Quality',
    desc: 'The video mixes real visual, audio, and text content effectively — not a placeholder mockup',
  },
  {
    id: 'technical',
    label: 'Technical Execution',
    desc: 'The saved project meets the structural bar: multiple combined elements and at least one text overlay',
  },
  {
    id: 'iteration',
    label: 'Editing Reasoning & Revision',
    desc: 'Written rationale explains specific editing choices, and the revision reflection names a real, specific improvement',
  },
  {
    id: 'communication',
    label: 'Communication',
    desc: 'Written planning and reflection are clear, specific, and easy to follow',
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeStats(data: VideoProjectData | null): ProjectStats {
  if (!data) {
    return { clipCount: 0, hasAudioTrack: false, voiceSegCount: 0, overlayCount: 0, combinesMultipleElements: false };
  }
  const clipCount = data.clips?.length ?? 0;
  const hasAudioTrack = !!data.audioTrack;
  const voiceSegCount = data.voiceSegs?.length ?? 0;
  const overlayCount = data.overlays?.length ?? 0;
  const combinesMultipleElements = clipCount >= 2 || (clipCount >= 1 && (voiceSegCount >= 1 || hasAudioTrack));
  return { clipCount, hasAudioTrack, voiceSegCount, overlayCount, combinesMultipleElements };
}

const statsMeetBar = (s: ProjectStats | null) =>
  !!s && s.combinesMultipleElements && s.overlayCount >= 1;

const scoreLabel = (s: number | null) => {
  if (s === null) return { text: 'Not assessed', color: 'text-muted',    bg: 'bg-gray-100',    border: 'border-gray-300'    };
  if (s === 3)    return { text: 'Advanced',     color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-hair' };
  if (s === 2)    return { text: 'Proficient',   color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-hair'    };
  if (s === 1)    return { text: 'Emerging',     color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-hair'   };
  return               { text: 'No Evidence',  color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-hair'     };
};

const writtenFilled = (p: AIVideoStudioPortfolio) =>
  [p.editingApproach, p.designRationale, p.revisionReflection].filter(v => v.trim().length > 30).length;

const projectReady = (p: AIVideoStudioPortfolio) =>
  !!p.chosenProjectId && statsMeetBar(p.chosenProjectStats);

const portfolioReady = (p: AIVideoStudioPortfolio) =>
  writtenFilled(p) === 3 && projectReady(p);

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

const AIVideoStudioCertificationPage: React.FC = () => {
  const { user } = useAuth();
  const branding = useBranding();

  const [view, setView]                         = useState<ViewMode>('overview');
  const [buildTab, setBuildTab]                 = useState<BuildTab>('written');
  const [portfolio, setPortfolio]               = useState<AIVideoStudioPortfolio>(EMPTY_PORTFOLIO);
  const [assessmentScores, setAssessmentScores] = useState<AssessmentScore[]>([]);
  const [sessionId]                             = useState(() => makeId());
  const [certName, setCertName]                 = useState('');
  const [isEvaluating, setIsEvaluating]         = useState(false);
  const [isGenCert, setIsGenCert]               = useState(false);
  const [evalError, setEvalError]               = useState('');
  const [dashboardRowId, setDashboardRowId]     = useState<string | null>(null);

  const [myProjects, setMyProjects]             = useState<SavedProject[]>([]);
  const [loadingProjects, setLoadingProjects]   = useState(false);

  const allProficient = assessmentScores.length === RUBRIC_DIMENSIONS.length &&
    assessmentScores.every(s => s.score !== null && s.score >= 2);

  const overallScore = assessmentScores.length > 0
    ? assessmentScores.reduce((s, a) => s + (a.score ?? 0), 0) / assessmentScores.length
    : null;

  // ── Load the student's own saved projects ──────────────────────────────────

  const refreshProjects = useCallback(async () => {
    if (!user?.id) return;
    setLoadingProjects(true);
    const { data } = await supabase
      .from('video_studio_projects')
      .select('id, name, created_at, project_data')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);
    setMyProjects(data ?? []);
    setLoadingProjects(false);
  }, [user?.id]);

  useEffect(() => { refreshProjects(); }, [refreshProjects]);

  // ── Dashboard ────────────────────────────────────────────────────────────────

  const saveToDashboard = useCallback(async (port: AIVideoStudioPortfolio, scores: AssessmentScore[] = []) => {
    if (!user?.id) return;
    const payload = {
      user_id:                          user.id,
      activity:                         CERT_ACTIVITY,
      category_activity:                'Tech Skills',
      ai_video_studio_cert_session_id:  sessionId,
      ai_video_studio_cert_portfolio:   port,
      ai_video_studio_cert_evaluation:  scores,
      progress:                         allProficient ? 'completed' : 'started',
      updated_at:                       new Date().toISOString(),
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

  const setWritten = (key: 'editingApproach' | 'designRationale' | 'revisionReflection', value: string) =>
    setPortfolio(prev => ({ ...prev, [key]: value }));

  // ── Project selection ────────────────────────────────────────────────────────

  const chooseProject = (project: SavedProject) => {
    const stats = computeStats(project.project_data);
    const updated: AIVideoStudioPortfolio = {
      ...portfolio,
      chosenProjectId: project.id,
      chosenProjectName: project.name,
      chosenProjectStats: stats,
    };
    setPortfolio(updated);
    saveToDashboard(updated);
  };

  // ── Evaluation ───────────────────────────────────────────────────────────────

  const handleEvaluate = async () => {
    if (isEvaluating || !portfolioReady(portfolio)) return;
    setIsEvaluating(true); setEvalError('');
    try {
      const stats = portfolio.chosenProjectStats;
      const prompt = `You are evaluating a student's AI Video Studio Certification portfolio from the ${branding.institutionName}.

The student's task: combine real video/audio elements into a coherent short video, pacing clips, voiceover, and text overlays on purpose, then explain their editing decisions.

=== WRITTEN COMPONENTS ===

EDITING APPROACH:
${portfolio.editingApproach}

DESIGN RATIONALE (for their saved video "${portfolio.chosenProjectName}"):
${portfolio.designRationale}

REVISION & ITERATION REFLECTION:
${portfolio.revisionReflection}

=== THE STUDENT'S SAVED AI VIDEO STUDIO PROJECT ===
Project name: ${portfolio.chosenProjectName}
Video clips: ${stats?.clipCount}
Background audio track: ${stats?.hasAudioTrack ? 'yes' : 'no'}
Voiceover segments: ${stats?.voiceSegCount}
Text overlays: ${stats?.overlayCount}

=== EVALUATION INSTRUCTIONS ===

Score the student on 5 dimensions (0–3 each) based on COMBINED evidence of written components AND the saved project's structure:

1. Structure & Pacing Planning (planning)
   0 = No clear reasoning for the editing/pacing choices in the written sections
   1 = Some reasoning but generic or not tied to the actual video
   2 = Clear, specific reasoning for the combination and pacing of clips/audio/overlays actually used
   3 = Exceptionally well-reasoned pacing; anticipates how a real viewer experiences the video moment to moment

2. Content Quality (content)
   0 = Video has little real content (placeholder-level clips or text)
   1 = Some real content but thin
   2 = Real visual, audio, and text content combined effectively, matching the stated audience/purpose
   3 = Exceptional content: specific, well-produced, overlays clearly add value beyond the audio/visual alone

3. Technical Execution (technical)
   0 = The saved project does not meet the structural bar (fails to combine multiple elements, or has no text overlay)
   1 = Meets the bar but minimally
   2 = Comfortably meets the bar: multiple combined elements (clips, voiceover, or audio) plus at least one well-used text overlay
   3 = Exceptional execution: sophisticated combination beyond the minimum requirement

4. Editing Reasoning & Revision (iteration)
   0 = Design rationale and revision reflection are vague or missing specifics
   1 = Some specifics but the revision reflection doesn't name a real, actionable change
   2 = Design rationale explains specific choices; revision reflection names a specific, real improvement
   3 = Exceptional reasoning throughout; revision shows genuine critical reflection on trade-offs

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

      const result = await chatJSON({ page: 'AIVideoStudioCertificationPage',
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert evaluator of video editing and production skills. Be specific. Always cite actual evidence from the portfolio or the saved project structure.',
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
          activityType: 'ai_video_studio_certification',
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
        description: 'Has demonstrated the ability to combine real video, audio, and text elements into a coherent, purposefully paced short video.',
        assessmentScores,
        branding,
        theme: 'rose',
        idPrefix: 'VIDS',
        filenameSuffix: 'AIVideoStudio',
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
                <Film size={32} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-ink">AI Video Studio Certification</h1>
              <p className="text-sm text-muted">Tech Skills Track · {branding.institutionName}</p>
              <p className="text-sm text-body leading-relaxed max-w-md mx-auto">
                Prove you can combine real video, audio, and text elements into a coherent short video — paced on purpose, not just assembled.
              </p>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-4">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">What you need to complete</h2>
              <div className="stack-y-3">
                {[
                  { icon: <PenLine size={16} />, colour: 'text-accent', title: 'Written Portfolio (3 sections)',
                    desc: 'Your editing approach, a design rationale for your video, and a revision reflection.',
                    done: wFilled === 3, progress: `${wFilled}/3 completed` },
                  { icon: <Film size={16} />, colour: 'text-blue-400', title: 'A Qualifying AI Video Studio Project',
                    desc: 'Build and save a real video in AI Video Studio first — combining multiple clips or a clip with voiceover, plus at least one text overlay — then pick it here.',
                    done: projectReady(portfolio), progress: portfolio.chosenProjectName ? `Selected: "${portfolio.chosenProjectName}"` : 'None selected yet' },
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
              <Link to="/tech-skills/ai-video-studio" className="flex items-center gap-1.5 text-xs text-accent hover:underline">
                Open AI Video Studio to build your video <ExternalLink size={11} />
              </Link>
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
    const pReady  = projectReady(portfolio);
    const ready   = portfolioReady(portfolio);

    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <Navbar />
        <main className="flex-1 overflow-y-auto relative z-10">
          <div className="max-w-2xl mx-auto px-6 py-6 stack-y-4">

            <div className="flex items-center justify-between">
              <button onClick={() => setView('overview')} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink transition-colors">← Overview</button>
              <div className="flex items-center gap-3 text-xs text-muted">
                <span className={wFilled === 3 ? 'text-accent font-semibold' : ''}>Written {wFilled}/3</span>
                <span>·</span>
                <span className={pReady ? 'text-accent font-semibold' : ''}>Project {pReady ? 'qualifies' : 'needed'}</span>
                {ready && <CheckCircle size={13} className="text-accent" />}
              </div>
            </div>

            <div className="flex gap-1 p-1 bg-paper rounded-xl">
              {(['written', 'project'] as BuildTab[]).map(tab => (
                <button key={tab} onClick={() => setBuildTab(tab)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${buildTab === tab ? 'bg-accent text-white' : 'text-muted hover:text-body'}`}>
                  {tab === 'written' ? `Written Portfolio (${wFilled}/3)` : 'Choose Your Project'}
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
                <button onClick={() => setBuildTab('project')}
                  className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                  Next: Choose Your Project <ArrowRight size={14} />
                </button>
              </div>
            )}

            {buildTab === 'project' && (
              <div className="stack-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted uppercase tracking-wider flex items-center gap-1.5">
                    <FolderOpen size={13} /> Your AI Video Studio Projects
                  </p>
                  <Link to="/tech-skills/ai-video-studio" className="flex items-center gap-1.5 text-xs text-accent hover:underline">
                    Build a new one <ExternalLink size={11} />
                  </Link>
                </div>

                {loadingProjects ? (
                  <div className="flex items-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" /> Loading your projects…</div>
                ) : myProjects.length === 0 ? (
                  <div className="p-5 bg-card border border-hair rounded-2xl text-sm text-muted">
                    You don't have any saved AI Video Studio projects yet. Open AI Video Studio, build a video that combines multiple clips (or a clip with voiceover) and at least one text overlay, save it, then come back here.
                  </div>
                ) : (
                  <div className="stack-y-2">
                    {myProjects.map(project => {
                      const stats = computeStats(project.project_data);
                      const meetsBar = statsMeetBar(stats);
                      const selected = portfolio.chosenProjectId === project.id;
                      return (
                        <button key={project.id} onClick={() => chooseProject(project)}
                          className={`w-full text-left flex items-start gap-3 p-4 rounded-xl border transition-all ${selected ? 'border-accent bg-accent/5' : 'border-hair bg-paper hover:border-hair hover:bg-card'}`}>
                          <div className={`flex-shrink-0 mt-0.5 ${meetsBar ? 'text-accent' : 'text-muted'}`}>
                            {meetsBar ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-ink">{project.name || 'Untitled Project'}</p>
                            <p className="text-xs text-muted mt-0.5 flex items-center gap-3">
                              <span>{stats.clipCount} clip{stats.clipCount !== 1 ? 's' : ''}</span>
                              <span className="flex items-center gap-1"><Mic size={11} /> {stats.voiceSegCount} voiceover</span>
                              <span className="flex items-center gap-1"><Music size={11} /> {stats.hasAudioTrack ? 'audio track' : 'no audio'}</span>
                              <span className="flex items-center gap-1"><Type size={11} /> {stats.overlayCount} overlay{stats.overlayCount !== 1 ? 's' : ''}</span>
                            </p>
                            {!meetsBar && (
                              <p className="text-xs text-amber-400 mt-1">
                                Needs multiple combined elements (2+ clips, or a clip with voiceover) plus at least one text overlay to qualify.
                              </p>
                            )}
                          </div>
                          {selected && <CheckCircle size={16} className="text-accent flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {pReady && (
                  <button onClick={() => setBuildTab('written')}
                    className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                    Back to your Design Rationale <ArrowRight size={14} />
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
            <div className="w-20 h-20 mx-auto rounded-2xl bg-rose-500 flex items-center justify-center">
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

export default AIVideoStudioCertificationPage;
