// src/pages/tech-skills/ModelCustomizerLabCertificationPage.tsx
//
// AI Model Customizer Certification
// Assesses whether a student can customize an AI assistant's behavior with
// a system prompt for a specific local audience, and prove — with actual
// before/after evidence — that the customization measurably helped, across
// more than one audience (so it isn't a one-off fluke).
//
// ModelCustomizerLabPage.tsx itself only requires ONE scenario run and a
// short free-text reflection, with no rubric/evaluation/certificate (a bare
// "progress: completed" flag) — this certification raises the bar: TWO
// different scenario runs, plus a structured written analysis of each that
// cites specific evidence from the actual model output.
//
// Portfolio structure (two parts):
//   WRITTEN — your customization strategy, and a structured analysis of
//             each of the two scenario runs (what was wrong with the
//             baseline, what you changed, and the actual evidence it worked)
//   RUNS    — two baseline-vs-custom comparisons across two DIFFERENT
//             audiences, using the same mechanic as ModelCustomizerLabPage
//
// Evaluation: 5 rubric dimensions, 0-3 each. Proficient (≥2) on all = certified.
//
// Dashboard columns (new):
//   model_customizer_cert_session_id  text
//   model_customizer_cert_portfolio   jsonb  — written sections + both scenario runs
//   model_customizer_cert_evaluation  jsonb  — per-criterion scores
//
// Activity stored as: 'AI Model Customizer Certification'
// Route: /certifications/model-customizer

import React, { useState, useCallback } from 'react';
import Navbar from '../../components/layout/Navbar';
import { supabase } from '../../lib/supabaseClient';
import { chatText, chatJSON } from '../../lib/chatClient';
import { useAuth } from '../../hooks/useAuth';
import { saveEvaluation } from '../../lib/evaluations';
import { useBranding } from '../../lib/useBranding';
import { generateCertificatePdf } from '../../lib/certificatePdf';
import {
  Sprout, Store, Languages, Award, Trophy, Loader2, Download, AlertCircle,
  Star, CheckCircle, ArrowRight, RefreshCw, PenLine, Lightbulb,
  Sparkles, Play, X,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssessmentScore {
  assessment_name: string;
  score: number | null;
  evidence: string | null;
}

interface Scenario {
  id: string;
  icon: React.ElementType;
  title: string;
  description: string;
  questions: string[];
}

const BASELINE_PROMPT = 'You are a generic, general-purpose AI assistant. Answer helpfully and concisely.';

const SCENARIOS: Scenario[] = [
  {
    id: 'farmer',
    icon: Sprout,
    title: 'A maize farmer asking for crop advice',
    description: 'Pests, pricing, and planting timing — explained in plain, practical language, not generic agronomy jargon.',
    questions: [
      "My maize leaves have small holes and some yellowing. What's likely wrong and what should I do first?",
      'When is the right time to plant maize if the rains are late this year?',
      'A trader is offering me a price for my harvest. How do I know if it is fair?',
      'Should I use fertilizer on every planting, or only sometimes?',
    ],
  },
  {
    id: 'shop',
    icon: Store,
    title: 'A small shop owner tracking sales and customers',
    description: 'Basic bookkeeping and inventory questions, answered the way a shop owner actually thinks about their business.',
    questions: [
      "I sold items on credit to three customers this week. What's the simplest way to track who owes me what?",
      'How do I know if a product is actually making me money after I account for what I paid for it?',
      'Should I restock an item that sells slowly but at a high profit, or focus only on fast-moving items?',
      'A customer wants a discount for buying in bulk. How should I think about whether to say yes?',
    ],
  },
  {
    id: 'pidgin',
    icon: Languages,
    title: 'A Pidgin-speaking customer-support assistant',
    description: "Not just a different topic — a different language. The assistant should actually respond in Nigerian Pidgin, not just know facts about it.",
    questions: [
      'My order never reach, wetin I go do?',
      'How much time e go take make dem refund my money?',
      'I wan change my delivery address, e possible?',
      'Why my payment no go through na?',
    ],
  },
];

interface RunResult {
  question: string;
  baseline: string | null;
  custom: string | null;
}

interface ScenarioRun {
  scenarioId: string;
  scenarioTitle: string;
  customPrompt: string;
  results: RunResult[];
}

interface ModelCustomizerPortfolio {
  customizationStrategy: string;
  analysisRun1: string;
  analysisRun2: string;
  runs: ScenarioRun[];
}

type ViewMode = 'overview' | 'build' | 'results' | 'certificate';
type BuildTab = 'written' | 'runs';

// ─── Constants ────────────────────────────────────────────────────────────────

const CERT_NAME     = 'AI Model Customizer';
const CERT_ACTIVITY = 'AI Model Customizer Certification';
const makeId        = () => crypto.randomUUID();
const MIN_RUNS      = 2;

const EMPTY_PORTFOLIO: ModelCustomizerPortfolio = {
  customizationStrategy: '',
  analysisRun1: '',
  analysisRun2: '',
  runs: [],
};

const WRITTEN_SECTIONS = [
  {
    key: 'customizationStrategy' as const,
    label: '1. Your Customization Strategy',
    icon: <Sparkles size={13} />,
    colour: 'border-hair bg-amber-500/5',
    placeholder: 'How do you decide what to put in a system prompt to adapt an assistant for a specific audience? What\'s the difference between telling it FACTS versus telling it HOW to behave and communicate? Write at least 3–4 sentences.',
    tip: 'The strongest system prompts change behavior, tone, and assumptions — not just subject matter. "Answer in Pidgin" and "assume the customer already tried the obvious fix" change HOW the assistant responds, not just WHAT it knows.',
    rows: 4,
  },
  {
    key: 'analysisRun1' as const,
    label: '2. Analysis — First Scenario Run',
    icon: <PenLine size={13} />,
    colour: 'border-hair bg-blue-500/5',
    placeholder: 'Run your first comparison below, then come back here. What specifically was wrong with the generic baseline\'s answers for this audience? What specific instructions did you add to fix that? Quote the actual difference you can see between the baseline and customized answers.',
    tip: 'Cite real text from your own run — a specific sentence the baseline got wrong or missed, and the corresponding sentence your customized prompt produced instead.',
    rows: 5,
  },
  {
    key: 'analysisRun2' as const,
    label: '3. Analysis — Second Scenario Run',
    icon: <PenLine size={13} />,
    colour: 'border-hair bg-green-500/5',
    placeholder: 'Run your second comparison on a DIFFERENT audience below, then come back here. Same questions: what was wrong with the baseline, what did you change, and what\'s the actual evidence it worked this time too?',
    tip: 'A customization strategy that only works once might be a fluke. This second, different audience is where you prove it generalizes.',
    rows: 5,
  },
];

const RUBRIC_DIMENSIONS = [
  {
    id: 'planning',
    label: 'Customization Strategy',
    desc: 'Correctly identifies audience-specific weaknesses in the baseline and designs targeted behavioral instructions, not generic tweaks',
  },
  {
    id: 'content',
    label: 'Measured Effectiveness',
    desc: 'Cites specific, real evidence of before/after difference from the actual comparison runs',
  },
  {
    id: 'technical',
    label: 'Technical Execution',
    desc: 'The system prompts are well-constructed and produce a genuinely different, audience-appropriate response versus baseline',
  },
  {
    id: 'iteration',
    label: 'Generalization',
    desc: 'The customization approach works across two different audiences, not just one lucky scenario',
  },
  {
    id: 'communication',
    label: 'Communication',
    desc: 'Written strategy and analyses are clear, specific, and easy to follow',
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

const writtenFilled = (p: ModelCustomizerPortfolio) =>
  [p.customizationStrategy, p.analysisRun1, p.analysisRun2].filter(v => v.trim().length > 30).length;

const runsReady = (p: ModelCustomizerPortfolio) =>
  p.runs.length >= MIN_RUNS &&
  p.runs.every(r => r.results.length > 0 && r.results.every(res => res.custom !== null)) &&
  new Set(p.runs.map(r => r.scenarioId)).size >= MIN_RUNS;

const portfolioReady = (p: ModelCustomizerPortfolio) =>
  writtenFilled(p) === 3 && runsReady(p);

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

const ModelCustomizerLabCertificationPage: React.FC = () => {
  const { user } = useAuth();
  const branding = useBranding();

  const [view, setView]                         = useState<ViewMode>('overview');
  const [buildTab, setBuildTab]                 = useState<BuildTab>('written');
  const [portfolio, setPortfolio]               = useState<ModelCustomizerPortfolio>(EMPTY_PORTFOLIO);
  const [assessmentScores, setAssessmentScores] = useState<AssessmentScore[]>([]);
  const [sessionId]                             = useState(() => makeId());
  const [certName, setCertName]                 = useState('');
  const [isEvaluating, setIsEvaluating]         = useState(false);
  const [isGenCert, setIsGenCert]               = useState(false);
  const [evalError, setEvalError]               = useState('');
  const [dashboardRowId, setDashboardRowId]     = useState<string | null>(null);

  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [draftPrompt, setDraftPrompt]           = useState('');
  const [draftResults, setDraftResults]         = useState<RunResult[] | null>(null);
  const [running, setRunning]                   = useState(false);
  const [runError, setRunError]                 = useState<string | null>(null);

  const allProficient = assessmentScores.length === RUBRIC_DIMENSIONS.length &&
    assessmentScores.every(s => s.score !== null && s.score >= 2);

  const overallScore = assessmentScores.length > 0
    ? assessmentScores.reduce((s, a) => s + (a.score ?? 0), 0) / assessmentScores.length
    : null;

  // ── Dashboard ────────────────────────────────────────────────────────────────

  const saveToDashboard = useCallback(async (port: ModelCustomizerPortfolio, scores: AssessmentScore[] = []) => {
    if (!user?.id) return;
    const payload = {
      user_id:                           user.id,
      activity:                          CERT_ACTIVITY,
      category_activity:                 'Tech Skills',
      model_customizer_cert_session_id:  sessionId,
      model_customizer_cert_portfolio:   port,
      model_customizer_cert_evaluation:  scores,
      progress:                          allProficient ? 'completed' : 'started',
      updated_at:                        new Date().toISOString(),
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

  const setWritten = (key: 'customizationStrategy' | 'analysisRun1' | 'analysisRun2', value: string) =>
    setPortfolio(prev => ({ ...prev, [key]: value }));

  // ── Scenario runs ────────────────────────────────────────────────────────────

  const usedScenarioIds = new Set(portfolio.runs.map(r => r.scenarioId));
  const activeScenario = SCENARIOS.find(s => s.id === activeScenarioId) ?? null;

  const startScenario = (id: string) => {
    setActiveScenarioId(id);
    setDraftPrompt('');
    setDraftResults(null);
    setRunError(null);
  };

  const runComparison = async () => {
    if (!activeScenario || !draftPrompt.trim() || running) return;
    setRunning(true);
    setRunError(null);
    setDraftResults(activeScenario.questions.map(q => ({ question: q, baseline: null, custom: null })));
    try {
      const next: RunResult[] = [];
      for (const question of activeScenario.questions) {
        const [baseline, custom] = await Promise.all([
          chatText({ messages: [{ role: 'user', content: question }], system: BASELINE_PROMPT, max_tokens: 300, page: 'ModelCustomizerLabCertificationPage' }),
          chatText({ messages: [{ role: 'user', content: question }], system: draftPrompt, max_tokens: 300, page: 'ModelCustomizerLabCertificationPage' }),
        ]);
        next.push({ question, baseline, custom });
        setDraftResults([...next, ...activeScenario.questions.slice(next.length).map(q => ({ question: q, baseline: null, custom: null }))]);
      }
      const run: ScenarioRun = { scenarioId: activeScenario.id, scenarioTitle: activeScenario.title, customPrompt: draftPrompt, results: next };
      const updated: ModelCustomizerPortfolio = {
        ...portfolio,
        runs: [...portfolio.runs.filter(r => r.scenarioId !== activeScenario.id), run],
      };
      setPortfolio(updated);
      saveToDashboard(updated);
    } catch (err: any) {
      setRunError(err?.message || 'Something went wrong running the comparison. Please try again.');
    } finally {
      setRunning(false);
    }
  };

  const removeRun = (scenarioId: string) => {
    const updated = { ...portfolio, runs: portfolio.runs.filter(r => r.scenarioId !== scenarioId) };
    setPortfolio(updated);
    if (activeScenarioId === scenarioId) { setActiveScenarioId(null); setDraftResults(null); setDraftPrompt(''); }
  };

  // ── Evaluation ───────────────────────────────────────────────────────────────

  const handleEvaluate = async () => {
    if (isEvaluating || !portfolioReady(portfolio)) return;
    setIsEvaluating(true); setEvalError('');
    try {
      const runsText = portfolio.runs.map((r, i) =>
        `--- RUN ${i + 1}: ${r.scenarioTitle} ---\nCUSTOM SYSTEM PROMPT:\n${r.customPrompt}\n\n` +
        r.results.map(res => `Q: ${res.question}\nBASELINE: ${(res.baseline ?? '').slice(0, 400)}\nCUSTOM: ${(res.custom ?? '').slice(0, 400)}`).join('\n\n')
      ).join('\n\n');

      const prompt = `You are evaluating a student's AI Model Customizer Certification portfolio from the ${branding.institutionName}.

The student's task: customize an AI assistant's behavior with a system prompt for a specific local audience, and prove — with real before/after evidence across TWO different audiences — that it measurably helped.

=== WRITTEN COMPONENTS ===

CUSTOMIZATION STRATEGY:
${portfolio.customizationStrategy}

ANALYSIS — FIRST SCENARIO RUN:
${portfolio.analysisRun1}

ANALYSIS — SECOND SCENARIO RUN:
${portfolio.analysisRun2}

=== THE ACTUAL COMPARISON RUNS ===
${runsText}

=== EVALUATION INSTRUCTIONS ===

Score the student on 5 dimensions (0–3 each) based on COMBINED evidence of written components AND the actual run transcripts:

1. Customization Strategy (planning)
   0 = No clear reasoning for what the system prompt changes or why
   1 = Some reasoning but generic, not tied to the specific audience's real needs
   2 = Clearly identifies specific baseline weaknesses and designs targeted behavioral instructions to fix them
   3 = Exceptionally sharp diagnosis of the baseline's failure mode, with a precisely targeted fix

2. Measured Effectiveness (content)
   0 = No real evidence cited, or the cited "evidence" doesn't actually appear in the transcripts
   1 = Some evidence cited but vague or weakly connected to the claimed improvement
   2 = Cites specific, real text differences between baseline and custom answers that support the claimed improvement
   3 = Exceptionally precise evidence; distinguishes genuine behavioral change from superficial wording differences

3. Technical Execution (technical)
   0 = Custom system prompts produce answers barely different from baseline
   1 = Some difference but inconsistent across questions
   2 = Custom prompts produce a genuinely different, audience-appropriate response across most questions
   3 = Exceptional system prompt design; consistently transforms the response in the intended way

4. Generalization (iteration)
   0 = Only one scenario shows real improvement, or both scenarios show the same superficial change
   1 = Some evidence of generalization but with a clear gap in one scenario
   2 = Customization approach demonstrably works across both different audiences
   3 = Exceptional generalization; each scenario's customization is tailored to that audience's distinct needs, not a copy-paste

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

      const result = await chatJSON({ page: 'ModelCustomizerLabCertificationPage',
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert evaluator of prompt-engineering and AI customization skills. Be specific. Always cite actual evidence from the portfolio or the run transcripts — never invent evidence that isn\'t there.',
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
          activityType: 'ai_model_customizer_certification',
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
        description: 'Has demonstrated the ability to customize an AI assistant\'s behavior with a system prompt for a specific local audience, and to prove — with real evidence across more than one audience — that the customization measurably helped.',
        assessmentScores,
        branding,
        theme: 'cyan',
        idPrefix: 'MODC',
        filenameSuffix: 'AIModelCustomizer',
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
                <Sparkles size={32} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-ink">AI Model Customizer Certification</h1>
              <p className="text-sm text-muted">Tech Skills Track · {branding.institutionName}</p>
              <p className="text-sm text-body leading-relaxed max-w-md mx-auto">
                Prove you can customize an AI assistant's behavior with a system prompt for a real local audience — and show real evidence it worked, across more than one audience.
              </p>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-4">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">What you need to complete</h2>
              <div className="stack-y-3">
                {[
                  { icon: <PenLine size={16} />, colour: 'text-accent', title: 'Written Portfolio (3 sections)',
                    desc: 'Your customization strategy, and a structured analysis of each of your two scenario runs.',
                    done: wFilled === 3, progress: `${wFilled}/3 completed` },
                  { icon: <Play size={16} />, colour: 'text-blue-400', title: `Two Scenario Runs (different audiences)`,
                    desc: 'Write a custom system prompt and run the baseline-vs-custom comparison for two different audiences.',
                    done: runsReady(portfolio), progress: `${portfolio.runs.length}/${MIN_RUNS} completed` },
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
    const rReady  = runsReady(portfolio);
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
                <span className={rReady ? 'text-accent font-semibold' : ''}>Runs {portfolio.runs.length}/{MIN_RUNS}</span>
                {ready && <CheckCircle size={13} className="text-accent" />}
              </div>
            </div>

            <div className="flex gap-1 p-1 bg-paper rounded-xl max-w-md">
              {(['written', 'runs'] as BuildTab[]).map(tab => (
                <button key={tab} onClick={() => setBuildTab(tab)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${buildTab === tab ? 'bg-accent text-white' : 'text-muted hover:text-body'}`}>
                  {tab === 'written' ? `Written Portfolio (${wFilled}/3)` : `Scenario Runs (${portfolio.runs.length}/${MIN_RUNS})`}
                </button>
              ))}
            </div>

            {buildTab === 'written' && (
              <div className="max-w-2xl stack-y-4">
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
                <button onClick={() => setBuildTab('runs')}
                  className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                  Next: Scenario Runs <ArrowRight size={14} />
                </button>
              </div>
            )}

            {buildTab === 'runs' && (
              <div className="stack-y-4">
                {portfolio.runs.length > 0 && (
                  <div className="stack-y-2">
                    <p className="text-xs font-semibold text-muted uppercase tracking-wider">Completed Runs</p>
                    {portfolio.runs.map(r => (
                      <div key={r.scenarioId} className="flex items-center gap-3 p-3 bg-surface border border-hair rounded-xl">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-ink">{r.scenarioTitle}</p>
                          <p className="text-xs text-muted">{r.results.length} questions compared</p>
                        </div>
                        <CheckCircle size={16} className="text-accent" />
                        <button onClick={() => removeRun(r.scenarioId)} className="p-1 text-muted hover:text-red-400 transition-colors"><X size={13} /></button>
                      </div>
                    ))}
                  </div>
                )}

                {!activeScenario ? (
                  <div className="stack-y-2">
                    <p className="text-xs font-semibold text-muted uppercase tracking-wider">
                      {portfolio.runs.length < MIN_RUNS ? `Choose a scenario (need ${MIN_RUNS - portfolio.runs.length} more, different from what you've already run)` : 'Add another run (optional)'}
                    </p>
                    {SCENARIOS.map(s => {
                      const Icon = s.icon;
                      const done = usedScenarioIds.has(s.id);
                      return (
                        <button key={s.id} onClick={() => startScenario(s.id)}
                          className={`w-full text-left flex items-start gap-3 p-4 rounded-xl border transition-all ${done ? 'border-hair bg-surface opacity-75' : 'border-hair bg-paper hover:border-accent hover:bg-card'}`}>
                          <Icon size={18} className="text-accent flex-shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-ink">{s.title}</p>
                            <p className="text-xs text-muted mt-0.5">{s.description}</p>
                          </div>
                          {done && <CheckCircle size={16} className="text-accent flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="stack-y-4">
                    <div className="flex items-center justify-between p-4 bg-surface border border-hair rounded-2xl">
                      <div className="flex items-center gap-2">
                        <activeScenario.icon size={18} className="text-accent" />
                        <span className="text-sm font-bold text-ink">{activeScenario.title}</span>
                      </div>
                      <button onClick={() => { setActiveScenarioId(null); setDraftResults(null); }}
                        className="text-xs font-semibold text-muted hover:text-ink">Change scenario</button>
                    </div>
                    <div className="p-4 bg-card border border-hair rounded-2xl stack-y-3">
                      <div className="p-3 bg-paper rounded-xl">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-muted mb-1">Baseline (fixed)</p>
                        <p className="text-xs text-muted">{BASELINE_PROMPT}</p>
                      </div>
                      <p className="text-sm font-bold text-ink">Your customized system prompt</p>
                      <textarea value={draftPrompt} onChange={e => setDraftPrompt(e.target.value)}
                        rows={6} placeholder="You are..."
                        disabled={running}
                        className="w-full bg-paper border border-hair rounded-xl px-3 py-2.5 text-sm text-body placeholder-muted outline-hidden focus:border-accent resize-none font-mono"
                      />
                      {runError && <p className="text-xs text-red-400">{runError}</p>}
                      <button onClick={runComparison} disabled={!draftPrompt.trim() || running}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent/90 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                        {running ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
                        {running ? 'Running…' : 'Run the comparison'}
                      </button>
                    </div>

                    {draftResults && (
                      <div className="stack-y-3">
                        {draftResults.map((r, i) => (
                          <div key={i} className="p-4 bg-card border border-hair rounded-2xl">
                            <p className="text-sm font-semibold text-ink mb-3">{r.question}</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="p-3 bg-paper rounded-xl">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted mb-1">Generic assistant</p>
                                {r.baseline === null ? <Loader2 size={13} className="animate-spin text-muted" /> : <p className="text-xs text-body whitespace-pre-wrap">{r.baseline}</p>}
                              </div>
                              <div className="p-3 bg-accent/5 border border-accent/20 rounded-xl">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-accent mb-1">Your customized assistant</p>
                                {r.custom === null ? <Loader2 size={13} className="animate-spin text-muted" /> : <p className="text-xs text-body whitespace-pre-wrap">{r.custom}</p>}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {rReady && (
                  <button onClick={() => setBuildTab('written')}
                    className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                    Back to your written analysis <ArrowRight size={14} />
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
            <div className="w-20 h-20 mx-auto rounded-2xl bg-cyan-500 flex items-center justify-center">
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

export default ModelCustomizerLabCertificationPage;
