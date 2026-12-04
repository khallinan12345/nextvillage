// src/pages/tech-skills/CreateGameCertificationPage.tsx
//
// Create Game Certification
// Assesses whether a student can turn a game idea into a working,
// genuinely playable mouse-only browser game, use the automated smoke
// test to find real problems, and iterate based on that feedback.
//
// Portfolio structure (two parts):
//   WRITTEN — design approach, a testing/debugging judgment question,
//             and an iteration reflection
//   GAME    — a live-built game (same chat-driven generation + smoke-test
//             mechanic as CreateGamePage.tsx), minimum 2 build/revision
//             requests with at least one completed automated test
//
// The game built here is for assessment only — it is stored inside the
// portfolio jsonb below, not published to student_games like a real
// Create Game project.
//
// Evaluation: 5 rubric dimensions, 0-3 each. Proficient (≥2) on all = certified.
//
// Dashboard columns (new):
//   create_game_cert_session_id  text
//   create_game_cert_portfolio   jsonb  — written sections + final game code
//   create_game_cert_evaluation  jsonb  — per-criterion scores
//
// Activity stored as: 'Create Game Certification'
// Route: /certifications/create-game

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Navbar from '../../components/layout/Navbar';
import { supabase } from '../../lib/supabaseClient';
import { chatText, chatJSON } from '../../lib/chatClient';
import { useAuth } from '../../hooks/useAuth';
import { saveEvaluation } from '../../lib/evaluations';
import { useBranding } from '../../lib/useBranding';
import { generateCertificatePdf } from '../../lib/certificatePdf';
import { buildHarnessedHtml, useGameSmokeTest, GameTestReport } from '../../lib/gameTestHarness';
import {
  Gamepad2, Award, Trophy, Loader2, Download, AlertCircle,
  Star, CheckCircle, ArrowRight, RefreshCw, PenLine, Send,
  Lightbulb, Sparkles, AlertTriangle, CheckCircle2,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssessmentScore {
  assessment_name: string;
  score: number | null;
  evidence: string | null;
}

interface Verdict {
  verdict: 'looks good' | 'needs work';
  summary: string;
  suggestions: string[];
}

interface CreateGamePortfolio {
  designApproach: string;
  testingJudgment: string;
  iterationReflection: string;
  gameBrief: string;
  gameCode: string | null;
  requestCount: number;
  lastVerdict: Verdict | null;
}

type ViewMode = 'overview' | 'build' | 'results' | 'certificate';
type BuildTab = 'written' | 'game';

// ─── Constants ────────────────────────────────────────────────────────────────

const CERT_NAME     = 'Create Game';
const CERT_ACTIVITY = 'Create Game Certification';
const makeId        = () => crypto.randomUUID();
const MIN_REQUESTS  = 2; // initial build + at least one revision

const EMPTY_PORTFOLIO: CreateGamePortfolio = {
  designApproach: '',
  testingJudgment: '',
  iterationReflection: '',
  gameBrief: '',
  gameCode: null,
  requestCount: 0,
  lastVerdict: null,
};

const WRITTEN_SECTIONS = [
  {
    key: 'designApproach' as const,
    label: '1. Your Design Approach',
    icon: <Gamepad2 size={13} />,
    colour: 'border-hair bg-amber-500/5',
    placeholder: 'Describe how you turn a vague game idea ("a game about catching fish") into a concrete, playable concept. What is the player trying to do? What makes it winnable, losable, and fun with mouse-only controls? Write at least 3–4 sentences.',
    tip: 'A playable game needs a clear goal, a clear way to fail, and feedback the player can see — score, a win state, a lose state. Decide these three things before anything else.',
    rows: 4,
  },
  {
    key: 'testingJudgment' as const,
    label: '2. Testing & Debugging Judgment',
    icon: <AlertTriangle size={13} />,
    colour: 'border-hair bg-red-500/5',
    placeholder: 'The automated smoke test reports: "Found a canvas: yes. Canvas visibly changed after simulated mouse movement: no. JavaScript errors: none." Is this game definitely broken? What would you check first before deciding, and why might "canvas did not visibly change" happen even in a working game?',
    tip: 'A weak signal (canvas not visibly changing) is not the same as a strong signal (an actual JavaScript error). Some browsers pause canvas redraws if the preview tab loses focus during the test — a good developer reads the code rather than panicking at one ambiguous signal.',
    rows: 5,
  },
  {
    key: 'iterationReflection' as const,
    label: '3. Iteration Reflection',
    icon: <RefreshCw size={13} />,
    colour: 'border-hair bg-green-500/5',
    placeholder: 'Build your game in the "Build Your Game" tab first, then come back here. What did the automated test or your own playtesting tell you after the first version? What did you ask Claude to change, and why? What would you still improve if you had more time?',
    tip: 'A real revision names something specific that was wrong or missing — not just "I made it better." This is the clearest evidence of whether you actually read the test results and your own playtest.',
    rows: 5,
  },
];

const RUBRIC_DIMENSIONS = [
  {
    id: 'design',
    label: 'Game Design',
    desc: 'The game has a clear goal, a way to win or lose, and visible feedback (score, state)',
  },
  {
    id: 'playability',
    label: 'Playability & Controls',
    desc: 'Mouse-only controls work as intended and the game is genuinely playable, not just rendered',
  },
  {
    id: 'testing',
    label: 'Testing Judgment',
    desc: 'Correctly distinguishes a real bug (a JS error) from a weak or ambiguous signal',
  },
  {
    id: 'iteration',
    label: 'Iteration & Revision',
    desc: 'Evidence of a specific, thoughtful improvement made after reviewing test results or playtesting',
  },
  {
    id: 'communication',
    label: 'Communication',
    desc: 'Written design approach and reflection are clear, specific, and easy to follow',
  },
];

// ─── Game-generation mechanics (mirrors CreateGamePage.tsx) ────────────────────

const GENERATION_SYSTEM_PROMPT = `You are generating a single, self-contained HTML file for a simple browser game designed by a student, to run inside a sandboxed iframe.

STRICT REQUIREMENTS:
- Output ONLY the complete HTML file — no markdown fences, no explanation, no commentary before or after.
- Single file: all CSS in a <style> tag, all JS in a <script> tag, no external files of any kind.
- Do NOT load any external resources — no <img src="https://...">, no web fonts, no CDN scripts, no audio files. Draw everything with canvas and CSS only.
- Must use a single <canvas> element as the game area.
- Controls: mouse/trackpad ONLY. Use mousemove, mousedown, mouseup, and click events on the canvas. Do NOT use keyboard events (keydown/keyup), do NOT use the contextmenu/right-click event, and do NOT rely on pointer lock.
- Do NOT call alert(), confirm(), or prompt() — the game runs in a sandboxed iframe where these are silently blocked. Show score, win/lose, and restart state by drawing text on the canvas instead.
- Do NOT use localStorage, sessionStorage, cookies, or any other persistence API.
- Keep the game genuinely playable and visually clear: draw a background, the player-controlled element, and any obstacles/targets every frame via requestAnimationFrame.
- Wrap the game loop defensively so a single bad frame can't crash the whole page.`;

function stripCodeFences(text: string): string {
  return text.trim().replace(/^```(?:html)?\n/i, '').replace(/\n```$/i, '');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const scoreLabel = (s: number | null) => {
  if (s === null) return { text: 'Not assessed', color: 'text-muted',    bg: 'bg-gray-100',    border: 'border-gray-300'    };
  if (s === 3)    return { text: 'Advanced',     color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-hair' };
  if (s === 2)    return { text: 'Proficient',   color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-hair'    };
  if (s === 1)    return { text: 'Emerging',     color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-hair'   };
  return               { text: 'No Evidence',  color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-hair'     };
};

const writtenFilled = (p: CreateGamePortfolio) =>
  [p.designApproach, p.testingJudgment, p.iterationReflection].filter(v => v.trim().length > 30).length;

const gameReady = (p: CreateGamePortfolio) =>
  !!p.gameCode && p.requestCount >= MIN_REQUESTS && !!p.lastVerdict;

const portfolioReady = (p: CreateGamePortfolio) =>
  writtenFilled(p) === 3 && gameReady(p);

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

const CreateGameCertificationPage: React.FC = () => {
  const { user } = useAuth();
  const branding = useBranding();

  const [view, setView]                         = useState<ViewMode>('overview');
  const [buildTab, setBuildTab]                 = useState<BuildTab>('written');
  const [portfolio, setPortfolio]               = useState<CreateGamePortfolio>(EMPTY_PORTFOLIO);
  const [assessmentScores, setAssessmentScores] = useState<AssessmentScore[]>([]);
  const [sessionId]                             = useState(() => makeId());
  const [certName, setCertName]                 = useState('');
  const [isEvaluating, setIsEvaluating]         = useState(false);
  const [isGenCert, setIsGenCert]               = useState(false);
  const [evalError, setEvalError]               = useState('');
  const [dashboardRowId, setDashboardRowId]     = useState<string | null>(null);

  const [briefInput, setBriefInput]             = useState('');
  const [changeInput, setChangeInput]           = useState('');
  const [generating, setGenerating]             = useState(false);
  const [genError, setGenError]                 = useState('');
  const [iframeVersion, setIframeVersion]       = useState(0);
  const [verdictLoading, setVerdictLoading]     = useState(false);
  const [showVerdictModal, setShowVerdictModal] = useState(false);

  const iframeRef    = useRef<HTMLIFrameElement>(null);
  const smoke        = useGameSmokeTest(iframeRef);
  const reviewedRef  = useRef(false);

  const allProficient = assessmentScores.length === RUBRIC_DIMENSIONS.length &&
    assessmentScores.every(s => s.score !== null && s.score >= 2);

  const overallScore = assessmentScores.length > 0
    ? assessmentScores.reduce((s, a) => s + (a.score ?? 0), 0) / assessmentScores.length
    : null;

  // ── Dashboard ────────────────────────────────────────────────────────────────

  const saveToDashboard = useCallback(async (port: CreateGamePortfolio, scores: AssessmentScore[] = []) => {
    if (!user?.id) return;
    const payload = {
      user_id:                      user.id,
      activity:                     CERT_ACTIVITY,
      category_activity:            'Tech Skills',
      create_game_cert_session_id:  sessionId,
      create_game_cert_portfolio:   port,
      create_game_cert_evaluation:  scores,
      progress:                     allProficient ? 'completed' : 'started',
      updated_at:                   new Date().toISOString(),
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

  const setWritten = (key: 'designApproach' | 'testingJudgment' | 'iterationReflection', value: string) =>
    setPortfolio(prev => ({ ...prev, [key]: value }));

  // ── AI review of the smoke-test report, once it lands ──────────────────────

  useEffect(() => {
    if (smoke.status !== 'done' && smoke.status !== 'timeout') return;
    if (!portfolio.gameCode) return;
    if (reviewedRef.current) return;
    reviewedRef.current = true;
    const report: GameTestReport = smoke.report ?? {
      hadCanvas: false,
      canvasChanged: 'unknown',
      errors: ['The game did not respond within 8 seconds — it may have an infinite loop or failed to load.'],
    };

    setVerdictLoading(true);
    chatJSON({
      page: 'CreateGameCertificationPage',
      system: 'You are reviewing an automated smoke-test report for a browser game a student built with AI help. JavaScript errors are a strong, reliable signal something is broken. Whether the canvas "visibly changed" is a much weaker signal — some browsers pause canvas redraws if the preview tab loses focus during the test, so canvasChanged:false with zero errors does NOT necessarily mean the game is broken; read the code to judge that case rather than treating it as a failure. Be encouraging but honest and concrete. Respond ONLY with JSON: {"verdict":"looks good"|"needs work","summary":"1-3 sentences in plain language for a student","suggestions":["short actionable tip", "..."]}',
      messages: [{
        role: 'user',
        content: `TEST REPORT:\n- Found a <canvas> element: ${report.hadCanvas}\n- Canvas visibly changed after simulated mouse movement/click: ${report.canvasChanged}\n- JavaScript errors caught: ${report.errors.length ? report.errors.join(' | ') : 'none'}\n\nGAME CODE:\n${(portfolio.gameCode || '').slice(0, 4000)}`,
      }],
      max_tokens: 400,
      temperature: 0.4,
    })
      .then(result => {
        const verdict: Verdict = {
          verdict: result?.verdict === 'looks good' ? 'looks good' : 'needs work',
          summary: typeof result?.summary === 'string' ? result.summary : 'The test finished, but the summary was empty.',
          suggestions: Array.isArray(result?.suggestions) ? result.suggestions : [],
        };
        setPortfolio(prev => {
          const updated = { ...prev, lastVerdict: verdict };
          saveToDashboard(updated);
          return updated;
        });
      })
      .catch(() => {
        const verdict: Verdict = {
          verdict: report.errors.length ? 'needs work' : 'looks good',
          summary: report.errors.length
            ? "The automated test hit some errors, but I couldn't reach Claude to summarize them — check the details below."
            : "The automated test ran without errors, but I couldn't reach Claude for a full review.",
          suggestions: [],
        };
        setPortfolio(prev => {
          const updated = { ...prev, lastVerdict: verdict };
          saveToDashboard(updated);
          return updated;
        });
      })
      .finally(() => setVerdictLoading(false));
  }, [smoke.status, smoke.report, portfolio.gameCode, saveToDashboard]);

  // ── Game generation ──────────────────────────────────────────────────────────

  const runGeneration = useCallback(async (userMessage: string, isFirst: boolean) => {
    setGenerating(true);
    setGenError('');
    try {
      const prompt = isFirst
        ? `A student wants to build this game: ${userMessage}\n\nGenerate the complete game.`
        : `Here is the current game's complete HTML:\n\n${portfolio.gameCode}\n\nThe student wants this change: ${userMessage}\n\nReturn the complete updated HTML file with this change applied, keeping everything else working and following all the original requirements.`;

      const html = stripCodeFences(await chatText({
        page: 'CreateGameCertificationPage',
        system: GENERATION_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 16000,
        temperature: 0.6,
      }));

      if (!/<\/html>/i.test(html)) {
        throw new Error('truncated');
      }

      const updated: CreateGamePortfolio = {
        ...portfolio,
        gameBrief: portfolio.gameBrief || userMessage,
        gameCode: html,
        requestCount: portfolio.requestCount + 1,
        lastVerdict: null,
      };
      setPortfolio(updated);
      saveToDashboard(updated);
      setIframeVersion(v => v + 1);
      smoke.reset();
      reviewedRef.current = false;
    } catch (err) {
      setGenError(
        err instanceof Error && err.message === 'truncated'
          ? "That game was too complex to finish in one go — try describing something a bit simpler, or ask for one feature at a time."
          : "Claude couldn't generate the game just now — please try again."
      );
    } finally {
      setGenerating(false);
    }
  }, [portfolio, saveToDashboard, smoke]);

  const handleStartGame = () => {
    const text = briefInput.trim();
    if (!text || generating) return;
    setBriefInput('');
    runGeneration(text, true);
  };

  const handleRequestChange = () => {
    const text = changeInput.trim();
    if (!text || generating) return;
    setChangeInput('');
    runGeneration(text, false);
  };

  const handleResetGame = () => {
    if (!window.confirm('Start over on your game? Your written sections will stay.')) return;
    const updated: CreateGamePortfolio = { ...portfolio, gameBrief: '', gameCode: null, requestCount: 0, lastVerdict: null };
    setPortfolio(updated);
    saveToDashboard(updated);
    smoke.reset();
    reviewedRef.current = false;
  };

  const harnessedHtml = portfolio.gameCode ? buildHarnessedHtml(portfolio.gameCode) : null;

  // ── Evaluation ───────────────────────────────────────────────────────────────

  const handleEvaluate = async () => {
    if (isEvaluating || !portfolioReady(portfolio)) return;
    setIsEvaluating(true); setEvalError('');
    try {
      const prompt = `You are evaluating a student's Create Game Certification portfolio from the ${branding.institutionName}.

The student's task: design and build a genuinely playable mouse-only browser game, use the automated smoke test to find real problems, and iterate based on that feedback.

=== WRITTEN COMPONENTS ===

DESIGN APPROACH:
${portfolio.designApproach}

TESTING & DEBUGGING JUDGMENT:
${portfolio.testingJudgment}

ITERATION REFLECTION:
${portfolio.iterationReflection}

=== THE STUDENT'S OWN GAME BRIEF ===
${portfolio.gameBrief}

=== FINAL GAME (${portfolio.requestCount} build/revision requests) ===
${(portfolio.gameCode ?? '').slice(0, 4000)}

=== MOST RECENT AUTOMATED TEST VERDICT ===
${portfolio.lastVerdict ? `${portfolio.lastVerdict.verdict}: ${portfolio.lastVerdict.summary}` : 'No verdict recorded'}

=== EVALUATION INSTRUCTIONS ===

Score the student on 5 dimensions (0–3 each) based on COMBINED evidence of written components, the final game code, and the test verdict:

1. Game Design (design)
   0 = No clear goal, no way to win or lose, or no visible feedback
   1 = Some game-design elements present but incomplete (e.g. no lose state, no score shown)
   2 = Clear goal, a win/lose condition, and visible feedback (score or state) all present
   3 = Exceptionally well-designed; clear escalating challenge or polish beyond the minimum

2. Playability & Controls (playability)
   0 = Game code does not follow the mouse-only control requirements, or reads as non-functional
   1 = Mostly follows requirements but has a clear gap (e.g. relies on keyboard, or missing requestAnimationFrame loop)
   2 = Mouse/trackpad controls implemented correctly; game loop runs every frame as required
   3 = Exceptionally responsive and clear controls; thoughtful game feel

3. Testing Judgment (testing)
   0 = Testing judgment answer shows no understanding of signal strength (treats every test result the same)
   1 = Some understanding but doesn't clearly distinguish a JS error from a weak/ambiguous signal
   2 = Clearly explains why a JS error is a strong signal and "canvas did not visibly change" is a weak one, with a reason
   3 = Exceptional reasoning; names specific, concrete steps to verify before concluding the game is broken

4. Iteration & Revision (iteration)
   0 = No real revision happened, or the reflection does not name a specific change
   1 = A revision happened but the reflection is vague about why
   2 = Reflection names a specific problem from the test/playtest and a specific fix that was requested
   3 = Exceptional iteration: a meaningful, well-reasoned improvement with clear thinking about what was wrong and why

5. Communication (communication)
   0 = Written sections are vague, very short, or hard to follow
   1 = Mostly clear but lacking specifics
   2 = Clear, specific writing throughout
   3 = Exceptionally clear and well-reasoned writing

Return valid JSON only (no markdown, no code fences):
{
  "scores": {
    "design": 0-3,
    "playability": 0-3,
    "testing": 0-3,
    "iteration": 0-3,
    "communication": 0-3
  },
  "evidence": {
    "design": "specific quote or observation from portfolio",
    "playability": "specific quote or observation",
    "testing": "specific quote or observation",
    "iteration": "specific quote or observation",
    "communication": "specific quote or observation"
  },
  "overall_score": 0.0-3.0,
  "can_advance": true or false,
  "summary": "2-3 sentences of specific, warm encouragement citing actual things the student did well",
  "main_growth_area": "1-2 sentences on the clearest area for improvement with a specific suggestion"
}`;

      const result = await chatJSON({ page: 'CreateGameCertificationPage',
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert evaluator of game design and front-end development skills. Be specific. Always cite actual evidence from the portfolio, the generated game code, or the test verdict.',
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
          activityType: 'create_game_certification',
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
        description: 'Has demonstrated the ability to design a genuinely playable browser game, build it with AI assistance, use automated test results to judge real problems, and revise it thoughtfully.',
        assessmentScores,
        branding,
        theme: 'teal',
        idPrefix: 'GAME',
        filenameSuffix: 'CreateGame',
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
                <Gamepad2 size={32} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-ink">Create Game Certification</h1>
              <p className="text-sm text-muted">Tech Skills Track · {branding.institutionName}</p>
              <p className="text-sm text-body leading-relaxed max-w-md mx-auto">
                Prove you can design and build a genuinely playable browser game — then use real test feedback to judge what's actually broken and improve it.
              </p>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-4">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">What you need to complete</h2>
              <div className="stack-y-3">
                {[
                  { icon: <PenLine size={16} />, colour: 'text-accent', title: 'Written Portfolio (3 sections)',
                    desc: 'Your design approach, a testing/debugging judgment answer, and an iteration reflection.',
                    done: wFilled === 3, progress: `${wFilled}/3 completed` },
                  { icon: <Gamepad2 size={16} />, colour: 'text-blue-400', title: 'A Built Game (tested + revised)',
                    desc: `Describe a real game idea, let Claude build it, let the automated test run, then request at least one real revision (minimum ${MIN_REQUESTS} build/revision requests total).`,
                    done: gameReady(portfolio), progress: `${portfolio.requestCount}/${MIN_REQUESTS} requests · test ${portfolio.lastVerdict ? 'complete' : 'pending'}` },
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
    const gReady  = gameReady(portfolio);
    const ready   = portfolioReady(portfolio);

    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <Navbar />
        <main className="flex-1 overflow-y-auto relative z-10">
          <div className="max-w-5xl mx-auto px-6 py-6 stack-y-4">

            <div className="flex items-center justify-between">
              <button onClick={() => setView('overview')} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink transition-colors">← Overview</button>
              <div className="flex items-center gap-3 text-xs text-muted">
                <span className={wFilled === 3 ? 'text-accent font-semibold' : ''}>Written {wFilled}/3</span>
                <span>·</span>
                <span className={gReady ? 'text-accent font-semibold' : ''}>Game {portfolio.requestCount}/{MIN_REQUESTS} requests</span>
                {ready && <CheckCircle size={13} className="text-accent" />}
              </div>
            </div>

            <div className="flex gap-1 p-1 bg-paper rounded-xl max-w-md">
              {(['written', 'game'] as BuildTab[]).map(tab => (
                <button key={tab} onClick={() => setBuildTab(tab)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${buildTab === tab ? 'bg-accent text-white' : 'text-muted hover:text-body'}`}>
                  {tab === 'written' ? `Written Portfolio (${wFilled}/3)` : 'Build Your Game'}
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
                <button onClick={() => setBuildTab('game')}
                  className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                  Next: Build Your Game <ArrowRight size={14} />
                </button>
              </div>
            )}

            {buildTab === 'game' && (
              <div className="stack-y-4">
                {!portfolio.gameCode ? (
                  <div className="max-w-xl p-5 bg-card border border-hair rounded-2xl stack-y-3">
                    <h3 className="text-sm font-bold text-ink">Describe the game you want to build</h3>
                    <p className="text-xs text-muted">
                      Pick a real idea — a game where you click, drag, or steer with the mouse. Claude will build it, then an automated test will play it and report back.
                    </p>
                    <textarea value={briefInput} onChange={e => setBriefInput(e.target.value)}
                      rows={3} placeholder='e.g. "A game where you click a bouncing ball to score points before it escapes the screen."'
                      disabled={generating}
                      className="w-full bg-paper border border-hair rounded-xl px-3 py-2.5 text-sm text-body placeholder-muted outline-hidden focus:border-accent resize-none"
                    />
                    {genError && <p className="text-xs text-red-400">{genError}</p>}
                    <button onClick={handleStartGame} disabled={!briefInput.trim() || generating}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent/90 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      {generating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                      {generating ? 'Building your game…' : 'Build my game'}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="bg-card border border-hair rounded-2xl overflow-hidden flex flex-col" style={{ height: '480px' }}>
                      {harnessedHtml && (
                        <iframe
                          key={iframeVersion}
                          ref={iframeRef}
                          title="Game preview"
                          srcDoc={harnessedHtml}
                          sandbox="allow-scripts"
                          onLoad={() => smoke.start()}
                          className="flex-1 w-full border-0"
                        />
                      )}
                      <div className="border-t border-hair px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          {smoke.status === 'running' || verdictLoading ? (
                            <><Loader2 size={13} className="animate-spin text-muted" /> <span className="text-muted">Claude is testing the game…</span></>
                          ) : portfolio.lastVerdict ? (
                            portfolio.lastVerdict.verdict === 'looks good' ? (
                              <><CheckCircle2 size={13} className="text-emerald-400" /> <span className="text-emerald-400 font-medium">Looks good</span></>
                            ) : (
                              <><AlertTriangle size={13} className="text-amber-400" /> <span className="text-amber-400 font-medium">Needs work</span></>
                            )
                          ) : <span className="text-muted">Not tested yet</span>}
                        </div>
                        {portfolio.lastVerdict && (
                          <button onClick={() => setShowVerdictModal(true)} className="text-muted hover:text-ink font-medium">
                            View details
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="bg-card border border-hair rounded-2xl p-4 stack-y-3 h-fit">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-muted uppercase">{portfolio.requestCount} request{portfolio.requestCount !== 1 ? 's' : ''}</p>
                        <button onClick={handleResetGame} className="text-xs text-muted hover:text-red-400 flex items-center gap-1">
                          <RefreshCw size={11} /> Start over
                        </button>
                      </div>
                      <textarea value={changeInput} onChange={e => setChangeInput(e.target.value)}
                        rows={3} placeholder='e.g. "Make the ball faster" or "Add a score counter"'
                        disabled={generating}
                        className="w-full bg-paper border border-hair rounded-xl px-3 py-2 text-sm text-body placeholder-muted outline-hidden focus:border-accent resize-none"
                      />
                      {genError && <p className="text-xs text-red-400">{genError}</p>}
                      <button onClick={handleRequestChange} disabled={!changeInput.trim() || generating}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-accent hover:bg-accent/90 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                        {generating ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                        {generating ? 'Updating…' : 'Request change'}
                      </button>
                    </div>
                  </div>
                )}

                {portfolio.gameCode && (
                  <button onClick={() => setBuildTab('written')}
                    className="max-w-xl w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                    Finish with your Iteration Reflection <ArrowRight size={14} />
                  </button>
                )}
              </div>
            )}
          </div>
        </main>

        {showVerdictModal && portfolio.lastVerdict && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-card border border-hair rounded-2xl shadow-xl p-6 max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto stack-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-ink flex items-center gap-2">
                  <Sparkles size={16} className="text-accent" /> AI Test Results
                </h3>
                <button onClick={() => setShowVerdictModal(false)} className="text-muted hover:text-ink">✕</button>
              </div>
              <p className="text-sm text-body">{portfolio.lastVerdict.summary}</p>
              {portfolio.lastVerdict.suggestions.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-muted uppercase mb-2">Suggestions</p>
                  <ul className="list-disc list-inside stack-y-1 text-sm text-body">
                    {portfolio.lastVerdict.suggestions.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}
              <button onClick={() => setShowVerdictModal(false)}
                className="w-full py-2.5 rounded-xl bg-accent hover:bg-accent/90 text-white font-medium text-sm">
                Close
              </button>
            </div>
          </div>
        )}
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
            <div className="w-20 h-20 mx-auto rounded-2xl bg-teal-500 flex items-center justify-center">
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

export default CreateGameCertificationPage;
