// src/pages/tech-skills/WebsiteBuilderCertificationPage.tsx
//
// Website Builder Certification
// Assesses whether a student can turn a vague client request into a
// planned, multi-page website with consistent navigation and
// audience-appropriate content — then iterate on it based on feedback.
//
// Portfolio structure (two parts):
//   WRITTEN — planning approach, a content/navigation plan for a given
//             brief, and a revision/iteration reflection
//   SITE    — a live-built multi-page site (same chat-driven generation
//             mechanic as WebsiteBuilderPage.tsx), minimum 3 pages
//
// The site built here is for assessment only — it is stored inside the
// portfolio jsonb below, not published to student_sites/student_site_pages
// like a real Website Builder project.
//
// Evaluation: 5 rubric dimensions, 0-3 each. Proficient (≥2) on all = certified.
//
// Dashboard columns (new):
//   website_builder_cert_session_id  text
//   website_builder_cert_portfolio   jsonb  — written sections + final site pages
//   website_builder_cert_evaluation  jsonb  — per-criterion scores
//
// Activity stored as: 'Website Builder Certification'
// Route: /certifications/website-builder

import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '../../components/layout/Navbar';
import { supabase } from '../../lib/supabaseClient';
import { chatJSON } from '../../lib/chatClient';
import { useAuth } from '../../hooks/useAuth';
import { saveEvaluation } from '../../lib/evaluations';
import { useBranding } from '../../lib/useBranding';
import { generateCertificatePdf } from '../../lib/certificatePdf';
import { buildSafeHtml } from '../../lib/sandboxSafety';
import {
  Globe, Award, Trophy, Loader2, Download, AlertCircle,
  Star, CheckCircle, ArrowRight, RefreshCw, PenLine, Send,
  Lightbulb, Layout, Sparkles, X, Plus, FileText,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssessmentScore {
  assessment_name: string;
  score: number | null;
  evidence: string | null;
}

interface SitePage {
  slug: string;
  title: string;
  html: string;
}

interface WebsiteBuilderPortfolio {
  planningApproach: string;
  audiencePlan: string;
  revisionReflection: string;
  siteBrief: string;
  pages: SitePage[] | null;
  requestCount: number;
}

type ViewMode = 'overview' | 'build' | 'results' | 'certificate';
type BuildTab = 'written' | 'site';

// ─── Constants ────────────────────────────────────────────────────────────────

const CERT_NAME     = 'Website Builder';
const CERT_ACTIVITY = 'Website Builder Certification';
const makeId        = () => crypto.randomUUID();
const MIN_PAGES     = 3;
const MIN_REQUESTS  = 2; // initial build + at least one revision

const EMPTY_PORTFOLIO: WebsiteBuilderPortfolio = {
  planningApproach: '',
  audiencePlan: '',
  revisionReflection: '',
  siteBrief: '',
  pages: null,
  requestCount: 0,
};

const WRITTEN_SECTIONS = [
  {
    key: 'planningApproach' as const,
    label: '1. Your Planning Approach',
    icon: <Layout size={13} />,
    colour: 'border-hair bg-amber-500/5',
    placeholder: 'Describe how you turn a vague request ("I need a website for my business") into a concrete plan. What questions do you ask first? How do you decide how many pages to build and what goes on each one? Write at least 3–4 sentences.',
    tip: 'Good planning starts with the visitor, not the pages: who is landing on this site, and what is the ONE thing you want them to do? The page list should follow from that answer.',
    rows: 4,
  },
  {
    key: 'audiencePlan' as const,
    label: '2. Content & Navigation Plan',
    icon: <FileText size={13} />,
    colour: 'border-hair bg-blue-500/5',
    placeholder: 'Write a specific plan for this brief: "A local tailoring shop in Yenagoa wants a 3-page website: Home, Services, Contact." What goes on each page, in what order, and why? What is the one action you want every visitor to take, and where does that call to action appear?',
    tip: 'Name real content, not placeholders — what headline, what services, what contact details. The navigation should make it obvious how to get from any page to any other page.',
    rows: 5,
  },
  {
    key: 'revisionReflection' as const,
    label: '3. Revision & Iteration',
    icon: <RefreshCw size={13} />,
    colour: 'border-hair bg-green-500/5',
    placeholder: 'Build your site in the "Build Your Site" tab first, then come back here. What did you ask Claude to change after seeing the first version, and why did you ask for that change? What would you still improve about your site if you had more time?',
    tip: 'A real revision names something specific that was wrong or missing in the first draft — not just "I made it better." This is the clearest evidence of whether you actually reviewed what was built.',
    rows: 5,
  },
];

const RUBRIC_DIMENSIONS = [
  {
    id: 'planning',
    label: 'Planning & Structure',
    desc: 'Clear multi-page plan with a logical reason for each page and a coherent navigation structure',
  },
  {
    id: 'content',
    label: 'Content Quality',
    desc: 'Audience-appropriate, specific content — no generic placeholder text',
  },
  {
    id: 'technical',
    label: 'Technical Execution',
    desc: 'The finished site has consistent navigation across pages and clean, working HTML',
  },
  {
    id: 'iteration',
    label: 'Iteration & Revision',
    desc: 'Evidence of a specific, thoughtful improvement made after reviewing the first version',
  },
  {
    id: 'communication',
    label: 'Communication',
    desc: 'Written planning and reflection are clear, specific, and easy to follow',
  },
];

// ─── Site-generation mechanics (mirrors WebsiteBuilderPage.tsx) ────────────────

const GENERATION_SYSTEM_PROMPT = `You are generating a small multi-page static website designed by a student for a certification exercise.

STRICT REQUIREMENTS:
- Respond ONLY with valid JSON in this exact shape, no markdown fences, no commentary before or after: {"pages": [{"slug": "home", "title": "Home", "html": "<!DOCTYPE html>..."}]}
- Each page's "html" is a COMPLETE, self-contained HTML document: its own <style> tag for CSS, no external stylesheets, fonts, scripts, or images.
- Every page must include the SAME simple navigation bar linking to every other page, using bare relative slugs as the href — e.g. <a href="about">About</a>, <a href="home">Home</a> — never a leading slash, never a file extension, never a full URL.
- Slugs must be short, lowercase, URL-safe (letters, numbers, hyphens only) and unique within the site. Always include a "home" page.
- Do NOT use localStorage, sessionStorage, cookies, or any other persistence API.
- Keep the design clean and readable: sensible spacing, a coherent color scheme, and real placeholder content based on what the student described (not lorem ipsum).`;

function buildPrompt(userMessage: string, pages: SitePage[] | null): string {
  if (!pages || !pages.length) {
    return `A student wants this website: ${userMessage}\n\nGenerate the complete multi-page site.`;
  }
  const currentPages = pages.map(p => `--- ${p.slug} (${p.title}) ---\n${p.html}`).join('\n\n');
  return `Here are the CURRENT pages of the site:\n\n${currentPages}\n\nThe student wants this change: ${userMessage}\n\nReturn the COMPLETE updated set of pages (same JSON shape) with this change applied — keep everything else working.`;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const scoreLabel = (s: number | null) => {
  if (s === null) return { text: 'Not assessed', color: 'text-muted',    bg: 'bg-gray-100',    border: 'border-gray-300'    };
  if (s === 3)    return { text: 'Advanced',     color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-hair' };
  if (s === 2)    return { text: 'Proficient',   color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-hair'    };
  if (s === 1)    return { text: 'Emerging',     color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-hair'   };
  return               { text: 'No Evidence',  color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-hair'     };
};

const writtenFilled = (p: WebsiteBuilderPortfolio) =>
  [p.planningApproach, p.audiencePlan, p.revisionReflection].filter(v => v.trim().length > 30).length;

const siteReady = (p: WebsiteBuilderPortfolio) =>
  !!p.pages && p.pages.length >= MIN_PAGES && p.requestCount >= MIN_REQUESTS;

const portfolioReady = (p: WebsiteBuilderPortfolio) =>
  writtenFilled(p) === 3 && siteReady(p);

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

const WebsiteBuilderCertificationPage: React.FC = () => {
  const { user } = useAuth();
  const branding = useBranding();

  const [view, setView]                         = useState<ViewMode>('overview');
  const [buildTab, setBuildTab]                 = useState<BuildTab>('written');
  const [portfolio, setPortfolio]               = useState<WebsiteBuilderPortfolio>(EMPTY_PORTFOLIO);
  const [assessmentScores, setAssessmentScores] = useState<AssessmentScore[]>([]);
  const [sessionId]                             = useState(() => makeId());
  const [certName, setCertName]                 = useState('');
  const [isEvaluating, setIsEvaluating]         = useState(false);
  const [isGenCert, setIsGenCert]               = useState(false);
  const [evalError, setEvalError]               = useState('');
  const [dashboardRowId, setDashboardRowId]     = useState<string | null>(null);

  const [activeSlug, setActiveSlug]             = useState<string | null>(null);
  const [briefInput, setBriefInput]             = useState('');
  const [changeInput, setChangeInput]           = useState('');
  const [generating, setGenerating]             = useState(false);
  const [genError, setGenError]                 = useState('');

  const allProficient = assessmentScores.length === RUBRIC_DIMENSIONS.length &&
    assessmentScores.every(s => s.score !== null && s.score >= 2);

  const overallScore = assessmentScores.length > 0
    ? assessmentScores.reduce((s, a) => s + (a.score ?? 0), 0) / assessmentScores.length
    : null;

  // ── Dashboard ────────────────────────────────────────────────────────────────

  const saveToDashboard = useCallback(async (port: WebsiteBuilderPortfolio, scores: AssessmentScore[] = []) => {
    if (!user?.id) return;
    const payload = {
      user_id:                          user.id,
      activity:                         CERT_ACTIVITY,
      category_activity:                'Tech Skills',
      website_builder_cert_session_id:  sessionId,
      website_builder_cert_portfolio:   port,
      website_builder_cert_evaluation:  scores,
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

  const setWritten = (key: 'planningApproach' | 'audiencePlan' | 'revisionReflection', value: string) =>
    setPortfolio(prev => ({ ...prev, [key]: value }));

  // ── Site generation ──────────────────────────────────────────────────────────

  const runGeneration = useCallback(async (userMessage: string) => {
    setGenerating(true);
    setGenError('');
    try {
      const prompt = buildPrompt(userMessage, portfolio.pages);
      const result = await chatJSON({
        page: 'WebsiteBuilderCertificationPage',
        system: GENERATION_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 20000,
        temperature: 0.6,
      });
      const newPages: SitePage[] = Array.isArray(result?.pages)
        ? result.pages.filter((p: any) => p && typeof p.slug === 'string' && typeof p.title === 'string' && typeof p.html === 'string')
        : [];
      if (!newPages.length) throw new Error('empty');
      const updated: WebsiteBuilderPortfolio = {
        ...portfolio,
        siteBrief: portfolio.siteBrief || userMessage,
        pages: newPages,
        requestCount: portfolio.requestCount + 1,
      };
      setPortfolio(updated);
      setActiveSlug(prev => (prev && newPages.some(p => p.slug === prev)) ? prev : newPages[0].slug);
      saveToDashboard(updated);
    } catch (err) {
      const isTruncated = err instanceof Error && err.message.startsWith('Failed to parse JSON response');
      setGenError(
        isTruncated
          ? "That site was too complex to finish in one go — try describing fewer pages, or ask for one page at a time."
          : "Claude couldn't generate the site just now — please try again."
      );
    } finally {
      setGenerating(false);
    }
  }, [portfolio, saveToDashboard]);

  const handleStartSite = () => {
    const text = briefInput.trim();
    if (!text || generating) return;
    setBriefInput('');
    runGeneration(text);
  };

  const handleRequestChange = () => {
    const text = changeInput.trim();
    if (!text || generating) return;
    setChangeInput('');
    runGeneration(text);
  };

  const handleResetSite = () => {
    if (!window.confirm('Start over on your site? Your written sections will stay.')) return;
    setPortfolio(prev => ({ ...prev, siteBrief: '', pages: null, requestCount: 0 }));
    setActiveSlug(null);
  };

  const activePage = portfolio.pages?.find(p => p.slug === activeSlug) ?? null;

  // ── Evaluation ───────────────────────────────────────────────────────────────

  const handleEvaluate = async () => {
    if (isEvaluating || !portfolioReady(portfolio)) return;
    setIsEvaluating(true); setEvalError('');
    try {
      const pagesText = (portfolio.pages ?? []).map(p =>
        `--- PAGE: ${p.slug} (${p.title}) ---\n${p.html.slice(0, 2500)}`
      ).join('\n\n');

      const prompt = `You are evaluating a student's Website Builder Certification portfolio from the ${branding.institutionName}.

The student's task: plan and build a real multi-page website, then revise it based on review.

=== WRITTEN COMPONENTS ===

PLANNING APPROACH:
${portfolio.planningApproach}

CONTENT & NAVIGATION PLAN (for the tailoring-shop brief):
${portfolio.audiencePlan}

REVISION & ITERATION REFLECTION:
${portfolio.revisionReflection}

=== THE STUDENT'S OWN SITE BRIEF ===
${portfolio.siteBrief}

=== FINAL SITE (${portfolio.pages?.length ?? 0} pages, ${portfolio.requestCount} build/revision requests) ===
${pagesText}

=== EVALUATION INSTRUCTIONS ===

Score the student on 5 dimensions (0–3 each) based on COMBINED evidence of written components AND the final site:

1. Planning & Structure (planning)
   0 = No clear plan; pages seem arbitrary or the navigation plan is missing/generic
   1 = Some planning but missing a clear reason for the page structure
   2 = Clear multi-page plan with a logical reason for each page and coherent navigation
   3 = Exceptionally well-reasoned structure; anticipates what a real visitor needs at each step

2. Content Quality (content)
   0 = Generic placeholder content, no sign of audience awareness
   1 = Some specific content but much of it generic
   2 = Audience-appropriate, specific content throughout — no lorem ipsum or filler
   3 = Exceptional content: specific, persuasive, clearly written for the stated audience and purpose

3. Technical Execution (technical)
   0 = Navigation is broken or inconsistent across pages, or HTML looks malformed
   1 = Mostly works but has at least one real navigation/consistency problem
   2 = Consistent navigation bar across all pages; clean, working HTML
   3 = Exceptional execution; thoughtful layout and styling beyond the minimum requirement

4. Iteration & Revision (iteration)
   0 = No real revision happened, or the reflection does not name a specific change
   1 = A revision happened but the reflection is vague about why
   2 = Reflection names a specific problem in the first draft and a specific fix that was requested
   3 = Exceptional iteration: a meaningful, well-reasoned improvement with clear thinking about what was wrong and why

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

      const result = await chatJSON({ page: 'WebsiteBuilderCertificationPage',
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert evaluator of website planning and front-end content skills. Be specific. Always cite actual evidence from the portfolio or the generated site.',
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
          activityType: 'website_builder_certification',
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
        description: 'Has demonstrated the ability to plan a multi-page website around a real audience and purpose, build it with AI assistance, and revise it thoughtfully based on review.',
        assessmentScores,
        branding,
        theme: 'indigo',
        idPrefix: 'WEBB',
        filenameSuffix: 'WebsiteBuilder',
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
                <Globe size={32} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-ink">Website Builder Certification</h1>
              <p className="text-sm text-muted">Tech Skills Track · {branding.institutionName}</p>
              <p className="text-sm text-body leading-relaxed max-w-md mx-auto">
                Prove you can plan, build, and revise a real multi-page website — with a clear structure, content written for a real audience, and a thoughtful improvement after review.
              </p>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-4">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">What you need to complete</h2>
              <div className="stack-y-3">
                {[
                  { icon: <PenLine size={16} />, colour: 'text-accent', title: 'Written Portfolio (3 sections)',
                    desc: 'Your planning approach, a content/navigation plan for a given brief, and a revision reflection.',
                    done: wFilled === 3, progress: `${wFilled}/3 completed` },
                  { icon: <Globe size={16} />, colour: 'text-blue-400', title: `A Built Website (minimum ${MIN_PAGES} pages)`,
                    desc: `Describe a real site idea, let Claude build it, then request at least one real revision (minimum ${MIN_REQUESTS} build/revision requests total).`,
                    done: siteReady(portfolio), progress: `${portfolio.pages?.length ?? 0}/${MIN_PAGES} pages · ${portfolio.requestCount}/${MIN_REQUESTS} requests` },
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
    const sReady  = siteReady(portfolio);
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
                <span className={sReady ? 'text-accent font-semibold' : ''}>Site {portfolio.pages?.length ?? 0}/{MIN_PAGES} pages</span>
                {ready && <CheckCircle size={13} className="text-accent" />}
              </div>
            </div>

            <div className="flex gap-1 p-1 bg-paper rounded-xl max-w-md">
              {(['written', 'site'] as BuildTab[]).map(tab => (
                <button key={tab} onClick={() => setBuildTab(tab)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${buildTab === tab ? 'bg-accent text-white' : 'text-muted hover:text-body'}`}>
                  {tab === 'written' ? `Written Portfolio (${wFilled}/3)` : 'Build Your Site'}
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
                <button onClick={() => setBuildTab('site')}
                  className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                  Next: Build Your Site <ArrowRight size={14} />
                </button>
              </div>
            )}

            {buildTab === 'site' && (
              <div className="stack-y-4">
                {!portfolio.pages ? (
                  <div className="max-w-xl p-5 bg-card border border-hair rounded-2xl stack-y-3">
                    <h3 className="text-sm font-bold text-ink">Describe the website you want to build</h3>
                    <p className="text-xs text-muted">
                      Pick a real idea — a local business, a club, a personal portfolio — and describe it in a sentence or two. Claude will build a complete multi-page site (minimum {MIN_PAGES} pages).
                    </p>
                    <textarea value={briefInput} onChange={e => setBriefInput(e.target.value)}
                      rows={3} placeholder='e.g. "A 3-page website for my aunt&apos;s tailoring shop in Yenagoa — Home, Services, Contact. She makes traditional and modern clothing."'
                      disabled={generating}
                      className="w-full bg-paper border border-hair rounded-xl px-3 py-2.5 text-sm text-body placeholder-muted outline-hidden focus:border-accent resize-none"
                    />
                    {genError && <p className="text-xs text-red-400">{genError}</p>}
                    <button onClick={handleStartSite} disabled={!briefInput.trim() || generating}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent/90 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      {generating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                      {generating ? 'Building your site…' : 'Build my site'}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                    <div className="lg:col-span-2 bg-card border border-hair rounded-2xl p-4 stack-y-3 h-fit">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-muted uppercase">{portfolio.pages.length} page{portfolio.pages.length !== 1 ? 's' : ''} · {portfolio.requestCount} request{portfolio.requestCount !== 1 ? 's' : ''}</p>
                        <button onClick={handleResetSite} className="text-xs text-muted hover:text-red-400 flex items-center gap-1">
                          <RefreshCw size={11} /> Start over
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {portfolio.pages.map(p => (
                          <button key={p.slug} onClick={() => setActiveSlug(p.slug)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${activeSlug === p.slug || (!activeSlug && p === portfolio.pages![0]) ? 'bg-accent text-white' : 'bg-paper text-muted hover:text-body'}`}>
                            {p.title}
                          </button>
                        ))}
                      </div>
                      <div className="pt-2 border-t border-hair stack-y-2">
                        <p className="text-xs font-semibold text-muted uppercase">Request a change</p>
                        <textarea value={changeInput} onChange={e => setChangeInput(e.target.value)}
                          rows={3} placeholder='e.g. "Add opening hours to the Contact page" or "Make the Home page headline more welcoming"'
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

                    <div className="lg:col-span-3 bg-card border border-hair rounded-2xl overflow-hidden" style={{ height: '520px' }}>
                      {activePage ? (
                        <iframe
                          key={activePage.slug + portfolio.requestCount}
                          title="Site preview"
                          srcDoc={buildSafeHtml(activePage.html)}
                          sandbox="allow-scripts"
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted text-sm">Select a page to preview.</div>
                      )}
                    </div>
                  </div>
                )}

                {portfolio.pages && (
                  <button onClick={() => setBuildTab('written')}
                    className="max-w-xl w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                    Finish with your Revision & Iteration reflection <ArrowRight size={14} />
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
            <div className="w-20 h-20 mx-auto rounded-2xl bg-indigo-500 flex items-center justify-center">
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

export default WebsiteBuilderCertificationPage;
