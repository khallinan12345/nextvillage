// src/pages/tech-skills/DocumentStudioCertificationPage.tsx
//
// Document Studio Certification
// Assesses whether a student can plan and lay out a real multi-page
// document — choosing column structure and typography on purpose, mixing
// text and images effectively — and explain their design decisions.
//
// Unlike Website Builder / Create Game, Document Studio's own pathway
// (DocumentStudioPage.tsx) is a manual WYSIWYG layout editor, not a
// chat-driven generator — there is no "describe it and Claude builds it"
// mechanic to re-host inside a cert page. So this certification instead
// verifies a REAL saved project from that editor (document_studio_projects,
// same table the pathway page itself reads/writes) against a minimum
// structural bar, then pairs it with a written design-rationale portfolio.
//
// Portfolio structure (two parts):
//   WRITTEN  — layout approach, a design rationale for the chosen project,
//              and a revision reflection
//   PROJECT  — one of the student's own saved Document Studio projects,
//              picked from document_studio_projects, meeting a minimum bar:
//              2+ pages, at least one multi-column page, and both a text
//              and an image block somewhere in the document
//
// Evaluation: 5 rubric dimensions, 0-3 each. Proficient (≥2) on all = certified.
//
// Dashboard columns (new):
//   document_studio_cert_session_id  text
//   document_studio_cert_portfolio   jsonb  — written sections + chosen project snapshot
//   document_studio_cert_evaluation  jsonb  — per-criterion scores
//
// Activity stored as: 'Document Studio Certification'
// Route: /certifications/document-studio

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
  FileText, Award, Trophy, Loader2, Download, AlertCircle,
  Star, CheckCircle, ArrowRight, RefreshCw, PenLine, Lightbulb,
  Sparkles, FolderOpen, Columns, Image as ImageIcon, ExternalLink,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssessmentScore {
  assessment_name: string;
  score: number | null;
  evidence: string | null;
}

interface DocPage {
  id: string;
  columns: 1 | 2 | 3;
  frames: { id: string; columnIndex: number; blocks: any[] }[];
  backgroundColor: string;
  marginPx: number;
  gapPx: number;
}

interface DocProjectData {
  name: string;
  pages: DocPage[];
  pageWidth: number;
  pageHeight: number;
  createdAt: string;
}

interface SavedProject {
  id: string;
  name: string;
  created_at: string;
  project_data: DocProjectData | null;
}

interface ProjectStats {
  pageCount: number;
  maxColumns: number;
  hasText: boolean;
  hasImage: boolean;
  textBlockCount: number;
  imageBlockCount: number;
}

interface DocumentStudioPortfolio {
  layoutApproach: string;
  designRationale: string;
  revisionReflection: string;
  chosenProjectId: string | null;
  chosenProjectName: string | null;
  chosenProjectStats: ProjectStats | null;
}

type ViewMode = 'overview' | 'build' | 'results' | 'certificate';
type BuildTab = 'written' | 'project';

// ─── Constants ────────────────────────────────────────────────────────────────

const CERT_NAME     = 'Document Studio';
const CERT_ACTIVITY = 'Document Studio Certification';
const makeId        = () => crypto.randomUUID();
const MIN_PAGES     = 2;

const EMPTY_PORTFOLIO: DocumentStudioPortfolio = {
  layoutApproach: '',
  designRationale: '',
  revisionReflection: '',
  chosenProjectId: null,
  chosenProjectName: null,
  chosenProjectStats: null,
};

const WRITTEN_SECTIONS = [
  {
    key: 'layoutApproach' as const,
    label: '1. Your Layout Approach',
    icon: <Columns size={13} />,
    colour: 'border-hair bg-amber-500/5',
    placeholder: 'Describe how you decide column layout and typography for a document. When would you use a single column versus two or three? How do font size and weight guide a reader\'s eye through the page? Write at least 3–4 sentences.',
    tip: 'Column count should follow the content: long-form prose usually reads better as a single wide column, while news/newsletter-style content often works better in two or three narrower columns.',
    rows: 4,
  },
  {
    key: 'designRationale' as const,
    label: '2. Design Rationale (for your saved document)',
    icon: <PenLine size={13} />,
    colour: 'border-hair bg-blue-500/5',
    placeholder: 'Describe the document you built in Document Studio: what is it for, and who is the audience? Why did you choose this column layout and typography? Where do your images reinforce the text, and why did you place them there?',
    tip: 'Name specifics — the actual column count you used, the actual font choices, the actual image placement — and say why each one serves the document\'s purpose.',
    rows: 5,
  },
  {
    key: 'revisionReflection' as const,
    label: '3. Revision & Iteration',
    icon: <RefreshCw size={13} />,
    colour: 'border-hair bg-green-500/5',
    placeholder: 'Looking at your saved document now, what would you still change if you had more time — a layout adjustment, a typography fix, different images? Be specific about what and why.',
    tip: 'A real revision names something specific that is still imperfect — not just "it could be better."',
    rows: 4,
  },
];

const RUBRIC_DIMENSIONS = [
  {
    id: 'planning',
    label: 'Layout & Structure Planning',
    desc: 'Column layout and page structure are chosen on purpose, with a clear reason for each',
  },
  {
    id: 'content',
    label: 'Content Quality',
    desc: 'The document mixes real text and image content effectively — not a placeholder mockup',
  },
  {
    id: 'technical',
    label: 'Technical Execution',
    desc: 'The saved project meets the structural bar: multiple pages, at least one multi-column page, both text and image blocks',
  },
  {
    id: 'iteration',
    label: 'Design Reasoning & Revision',
    desc: 'Written rationale explains specific design choices, and the revision reflection names a real, specific improvement',
  },
  {
    id: 'communication',
    label: 'Communication',
    desc: 'Written planning and reflection are clear, specific, and easy to follow',
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Measures visible text length only — parsed via DOMParser (never
// inserted into the live document, and its parsed nodes are never
// rendered), not a regex tag-strip, which CodeQL flags as an incomplete
// sanitization pattern even where, as here, the result is only used for
// a length check and never rendered as HTML.
function visibleTextLength(html: string): number {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim().length ?? 0;
}

function computeStats(data: DocProjectData | null): ProjectStats {
  if (!data?.pages?.length) {
    return { pageCount: 0, maxColumns: 0, hasText: false, hasImage: false, textBlockCount: 0, imageBlockCount: 0 };
  }
  let maxColumns = 0, textBlockCount = 0, imageBlockCount = 0;
  for (const page of data.pages) {
    maxColumns = Math.max(maxColumns, page.columns ?? 1);
    for (const frame of page.frames ?? []) {
      for (const block of frame.blocks ?? []) {
        if (block?.type === 'text' && typeof block.content === 'string' && visibleTextLength(block.content) > 20) textBlockCount++;
        if (block?.type === 'image' && block.src) imageBlockCount++;
      }
    }
  }
  return {
    pageCount: data.pages.length,
    maxColumns,
    hasText: textBlockCount > 0,
    hasImage: imageBlockCount > 0,
    textBlockCount,
    imageBlockCount,
  };
}

const statsMeetBar = (s: ProjectStats | null) =>
  !!s && s.pageCount >= MIN_PAGES && s.maxColumns >= 2 && s.hasText && s.hasImage;

const scoreLabel = (s: number | null) => {
  if (s === null) return { text: 'Not assessed', color: 'text-muted',    bg: 'bg-gray-100',    border: 'border-gray-300'    };
  if (s === 3)    return { text: 'Advanced',     color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-hair' };
  if (s === 2)    return { text: 'Proficient',   color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-hair'    };
  if (s === 1)    return { text: 'Emerging',     color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-hair'   };
  return               { text: 'No Evidence',  color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-hair'     };
};

const writtenFilled = (p: DocumentStudioPortfolio) =>
  [p.layoutApproach, p.designRationale, p.revisionReflection].filter(v => v.trim().length > 30).length;

const projectReady = (p: DocumentStudioPortfolio) =>
  !!p.chosenProjectId && statsMeetBar(p.chosenProjectStats);

const portfolioReady = (p: DocumentStudioPortfolio) =>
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

const DocumentStudioCertificationPage: React.FC = () => {
  const { user } = useAuth();
  const branding = useBranding();

  const [view, setView]                         = useState<ViewMode>('overview');
  const [buildTab, setBuildTab]                 = useState<BuildTab>('written');
  const [portfolio, setPortfolio]               = useState<DocumentStudioPortfolio>(EMPTY_PORTFOLIO);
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
      .from('document_studio_projects')
      .select('id, name, created_at, project_data')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);
    setMyProjects(data ?? []);
    setLoadingProjects(false);
  }, [user?.id]);

  useEffect(() => { refreshProjects(); }, [refreshProjects]);

  // ── Dashboard ────────────────────────────────────────────────────────────────

  const saveToDashboard = useCallback(async (port: DocumentStudioPortfolio, scores: AssessmentScore[] = []) => {
    if (!user?.id) return;
    const payload = {
      user_id:                          user.id,
      activity:                         CERT_ACTIVITY,
      category_activity:                'Tech Skills',
      document_studio_cert_session_id:  sessionId,
      document_studio_cert_portfolio:   port,
      document_studio_cert_evaluation:  scores,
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

  const setWritten = (key: 'layoutApproach' | 'designRationale' | 'revisionReflection', value: string) =>
    setPortfolio(prev => ({ ...prev, [key]: value }));

  // ── Project selection ────────────────────────────────────────────────────────

  const chooseProject = (project: SavedProject) => {
    const stats = computeStats(project.project_data);
    const updated: DocumentStudioPortfolio = {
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
      const prompt = `You are evaluating a student's Document Studio Certification portfolio from the ${branding.institutionName}.

The student's task: plan and lay out a real multi-page document with purposeful column structure and typography, mixing text and images effectively, then explain their design decisions.

=== WRITTEN COMPONENTS ===

LAYOUT APPROACH:
${portfolio.layoutApproach}

DESIGN RATIONALE (for their saved document "${portfolio.chosenProjectName}"):
${portfolio.designRationale}

REVISION & ITERATION REFLECTION:
${portfolio.revisionReflection}

=== THE STUDENT'S SAVED DOCUMENT STUDIO PROJECT ===
Project name: ${portfolio.chosenProjectName}
Pages: ${stats?.pageCount}
Maximum columns used on any page: ${stats?.maxColumns}
Text blocks with real content: ${stats?.textBlockCount}
Image blocks: ${stats?.imageBlockCount}

=== EVALUATION INSTRUCTIONS ===

Score the student on 5 dimensions (0–3 each) based on COMBINED evidence of written components AND the saved project's structure:

1. Layout & Structure Planning (planning)
   0 = No clear reasoning for layout choices in the written sections
   1 = Some reasoning but generic or not tied to the actual document
   2 = Clear, specific reasoning for the column layout and typography choices actually used
   3 = Exceptionally well-reasoned structure; anticipates how a real reader scans the page

2. Content Quality (content)
   0 = Document has little real text/image content (placeholder-level)
   1 = Some real content but thin
   2 = Real text and image content mixed effectively, matching the stated audience/purpose
   3 = Exceptional content: specific, well-written, images clearly reinforce the text

3. Technical Execution (technical)
   0 = The saved project does not meet the structural bar (fewer than 2 pages, no multi-column page, or missing text/image mix)
   1 = Meets the bar but minimally (barely 2 pages, barely 2 columns)
   2 = Comfortably meets the bar: multiple pages, at least one well-used multi-column page, real text and image blocks
   3 = Exceptional execution: sophisticated layout choices beyond the minimum requirement

4. Design Reasoning & Revision (iteration)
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

      const result = await chatJSON({ page: 'DocumentStudioCertificationPage',
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert evaluator of document layout and design skills. Be specific. Always cite actual evidence from the portfolio or the saved project structure.',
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
          activityType: 'document_studio_certification',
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
        description: 'Has demonstrated the ability to plan and lay out a real multi-page document with purposeful column structure and typography, mixing text and images effectively.',
        assessmentScores,
        branding,
        theme: 'violet',
        idPrefix: 'DOCS',
        filenameSuffix: 'DocumentStudio',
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
                <FileText size={32} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-ink">Document Studio Certification</h1>
              <p className="text-sm text-muted">Tech Skills Track · {branding.institutionName}</p>
              <p className="text-sm text-body leading-relaxed max-w-md mx-auto">
                Prove you can plan and lay out a real multi-page document — with a purposeful column structure, thoughtful typography, and text and images working together.
              </p>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-4">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">What you need to complete</h2>
              <div className="stack-y-3">
                {[
                  { icon: <PenLine size={16} />, colour: 'text-accent', title: 'Written Portfolio (3 sections)',
                    desc: 'Your layout approach, a design rationale for your document, and a revision reflection.',
                    done: wFilled === 3, progress: `${wFilled}/3 completed` },
                  { icon: <FileText size={16} />, colour: 'text-blue-400', title: 'A Qualifying Document Studio Project',
                    desc: `Build and save a real document in Document Studio first — at least ${MIN_PAGES} pages, with a multi-column page and both text and image content — then pick it here.`,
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
              <Link to="/tech-skills/document-studio" className="flex items-center gap-1.5 text-xs text-accent hover:underline">
                Open Document Studio to build your document <ExternalLink size={11} />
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
                    <FolderOpen size={13} /> Your Document Studio Projects
                  </p>
                  <Link to="/tech-skills/document-studio" className="flex items-center gap-1.5 text-xs text-accent hover:underline">
                    Build a new one <ExternalLink size={11} />
                  </Link>
                </div>

                {loadingProjects ? (
                  <div className="flex items-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" /> Loading your projects…</div>
                ) : myProjects.length === 0 ? (
                  <div className="p-5 bg-card border border-hair rounded-2xl text-sm text-muted">
                    You don't have any saved Document Studio projects yet. Open Document Studio, build a document with at least {MIN_PAGES} pages — including one multi-column page and both text and image content — save it, then come back here.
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
                            <p className="text-sm font-semibold text-ink">{project.name || 'Untitled'}</p>
                            <p className="text-xs text-muted mt-0.5 flex items-center gap-3">
                              <span>{stats.pageCount} page{stats.pageCount !== 1 ? 's' : ''}</span>
                              <span className="flex items-center gap-1"><Columns size={11} /> up to {stats.maxColumns} column{stats.maxColumns !== 1 ? 's' : ''}</span>
                              <span className="flex items-center gap-1"><ImageIcon size={11} /> {stats.imageBlockCount} image{stats.imageBlockCount !== 1 ? 's' : ''}</span>
                            </p>
                            {!meetsBar && (
                              <p className="text-xs text-amber-400 mt-1">
                                Needs {MIN_PAGES}+ pages, a multi-column page, and both text and image content to qualify.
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
            <div className="w-20 h-20 mx-auto rounded-2xl bg-violet-500 flex items-center justify-center">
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

export default DocumentStudioCertificationPage;
