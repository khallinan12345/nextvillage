// src/pages/trades/TradeFoundationsPage.tsx
//
// Generic foundations (teaching) page for a vocational "trade" pathway,
// piloted with Computer Repair Technician. One page serves every future
// trade pathway — the curriculum content comes from trade_curriculum_topics
// (looked up by the pathway's slug), not from this file. Mirrors the
// established tutoring-page pattern (see FinancialLiteracyPage.tsx): a
// per-turn <rubric> tag for live scoring, a reflection + full-conversation
// assessment to mark completion, progress stored on the existing `dashboard`
// table. Not linked from main navigation yet — reachable via the Pathways
// Explorer's deep-dive link or a direct URL, same private-pilot caution the
// personalized-journey feature itself used.

import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ChatSurface, { type ChatSurfaceMessage } from '../../components/chat/ChatSurface';
import { RichMarkdown } from '../../components/viz/RichMarkdown';
import { buildVizInstructions } from '../../components/viz/vizPrompt';
import { supabase } from '../../lib/supabaseClient';
import { chatText, chatJSON } from '../../lib/chatClient';
import { saveEvaluation } from '../../lib/evaluations';
import { useAuth } from '../../hooks/useAuth';
import {
  type TradeTopic, type TurnRubric, type FullAssessment,
  TRADE_RUBRIC_CRITERIA, SCORE_LABELS,
  buildTradeFoundationsPrompt, buildTradeAssessmentPrompt,
  splitTradeRubric, minScore, normalizeAssessment,
} from '../../lib/tradeFoundationsPrompt';

type Phase = 'loading' | 'chat' | 'error' | 'not-found';
type Message = { role: 'user' | 'assistant'; content: string };
type ScoreMap = Record<string, { score: number; evidence: string }>;

function openingMessage(pathwayName: string, firstTopic: TradeTopic | undefined): string {
  return `Welcome! This is where you'll build real, hands-on ${pathwayName} skills, one topic at a time.${
    firstTopic ? `\n\nWe'll start with **${firstTopic.title}**.` : ''
  } Ready to begin?`;
}

export default function TradeFoundationsPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();

  const [phase, setPhase] = useState<Phase>('loading');
  const [pathwayName, setPathwayName] = useState<string>('');
  const [topics, setTopics] = useState<TradeTopic[]>([]);
  const [learnerInterest, setLearnerInterest] = useState<string | null>(null);
  const [dashboardId, setDashboardId] = useState<string | null>(null);
  const [progress, setProgress] = useState<'not started' | 'started' | 'completed'>('not started');

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [latestRubric, setLatestRubric] = useState<TurnRubric | null>(null);

  const [showReflection, setShowReflection] = useState(false);
  const [reflection, setReflection] = useState('');
  const [assessing, setAssessing] = useState(false);
  const [assessment, setAssessment] = useState<FullAssessment | null>(null);

  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!slug || !user?.id) return;
      setPhase('loading');

      const { data: moduleRow, error: moduleErr } = await supabase
        .from('learning_modules')
        .select('learning_module_id, title')
        .eq('category', 'Trade Skills')
        .eq('sub_category', slug)
        .maybeSingle();
      if (cancelled) return;
      if (moduleErr || !moduleRow) { setPhase('not-found'); return; }

      const { data: catalog } = await supabase.rpc('pathway_catalog');
      if (cancelled) return;
      const row = Array.isArray(catalog) ? catalog.find((p: any) => p.slug === slug) : null;
      if (!row) { setPhase('not-found'); return; }
      setPathwayName(row.name);

      const { data: topicRows } = await supabase
        .from('trade_curriculum_topics')
        .select('topic_number, title, learning_objective, teaching_notes, safety_notes')
        .eq('pathway_id', row.id)
        .order('topic_number', { ascending: true });
      if (cancelled) return;
      const loadedTopics = Array.isArray(topicRows) ? (topicRows as TradeTopic[]) : [];
      setTopics(loadedTopics);

      const { data: goal } = await supabase.rpc('current_learner_goal').maybeSingle();
      if (cancelled) return;
      setLearnerInterest((goal as any)?.goal_text ?? null);

      const { data: dashRow } = await supabase
        .from('dashboard')
        .select('id, progress, rubric_scores, chat_history')
        .eq('user_id', user.id)
        .eq('learning_module_id', moduleRow.learning_module_id)
        .maybeSingle();
      if (cancelled) return;

      let id = dashRow?.id ?? null;
      if (!id) {
        const { data: created, error: createErr } = await supabase
          .from('dashboard')
          .insert({
            user_id: user.id,
            learning_module_id: moduleRow.learning_module_id,
            activity: moduleRow.title,
            title: moduleRow.title,
            category_activity: 'Trade Skills',
            sub_category: slug,
            progress: 'started',
          })
          .select('id')
          .single();
        if (!createErr && created) id = created.id;
        else if (createErr?.code === '23505') {
          const { data: existing } = await supabase
            .from('dashboard').select('id')
            .eq('user_id', user.id).eq('learning_module_id', moduleRow.learning_module_id)
            .maybeSingle();
          id = existing?.id ?? null;
        }
      }
      if (cancelled) return;
      if (!id) { setPhase('error'); return; }
      setDashboardId(id);
      setProgress((dashRow?.progress as any) ?? 'started');

      const savedHistory = (() => {
        try {
          const parsed = typeof dashRow?.chat_history === 'string' ? JSON.parse(dashRow.chat_history) : dashRow?.chat_history;
          return Array.isArray(parsed) ? parsed as Message[] : [];
        } catch { return []; }
      })();

      const initial: Message[] = savedHistory.length
        ? savedHistory
        : [{ role: 'assistant', content: openingMessage(row.name, loadedTopics[0]) }];
      setMessages(initial);

      const lastAssistant = [...initial].reverse().find(m => m.role === 'assistant');
      if (lastAssistant) {
        const { rubric } = splitTradeRubric(lastAssistant.content);
        if (rubric) setLatestRubric(rubric);
      }

      setPhase('chat');
    })();
    return () => { cancelled = true; };
  }, [slug, user?.id]);

  useEffect(() => {
    if (transcriptRef.current) transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
  }, [messages, busy]);

  const persistTurn = async (history: Message[], rubric: TurnRubric | null) => {
    if (!dashboardId) return;
    const update: Record<string, any> = { chat_history: JSON.stringify(history), updated_at: new Date().toISOString() };
    if (rubric) {
      const scores: ScoreMap = Object.fromEntries(Object.entries(rubric.scores).map(([k, v]) => [k, { score: v.score, evidence: v.evidence }]));
      update.rubric_scores = scores;
      update.certification_evaluation_score = minScore(scores);
    }
    const { error } = await supabase.from('dashboard').update(update).eq('id', dashboardId);
    if (error) console.warn('[TradeFoundations] Turn save failed (non-blocking):', error);
  };

  async function send() {
    const text = input.trim();
    if (!text || busy || phase !== 'chat') return;
    const history: Message[] = [...messages, { role: 'user', content: text }];
    setMessages(history);
    setInput('');
    setBusy(true);
    setNotice(null);
    try {
      const systemPrompt = buildTradeFoundationsPrompt({ pathwayName, topics, learnerInterest })
        + buildVizInstructions('trades');
      const reply = await chatText({
        page: 'TradeFoundationsPage',
        system: systemPrompt,
        messages: history.slice(1).slice(-24),
        max_tokens: 900,
        temperature: 0.6,
      });
      const content = reply?.trim() || 'Sorry, I could not answer that. Please try again.';
      const final: Message[] = [...history, { role: 'assistant', content }];
      setMessages(final);
      const { rubric } = splitTradeRubric(content);
      if (rubric) setLatestRubric(rubric);
      await persistTurn(final, rubric);
    } catch {
      setNotice('The coach could not answer just now. Please try sending your message again.');
      setMessages(messages);
      setInput(text);
    } finally {
      setBusy(false);
    }
  }

  const runFullAssessment = async (reflectionText?: string): Promise<FullAssessment | null> => {
    const transcript = messages
      .slice(-30)
      .map(m => `${m.role === 'assistant' ? 'Coach' : 'Learner'}: ${splitTradeRubric(m.content).text.slice(0, 800)}`)
      .join('\n\n');
    try {
      const raw = await chatJSON({
        page: 'TradeFoundationsPage',
        system: 'You are a fair, evidence-based trade-skills assessor. Respond only with valid JSON.',
        messages: [{ role: 'user', content: buildTradeAssessmentPrompt({ pathwayName, transcript, reflection: reflectionText }) }],
        max_tokens: 1500,
        temperature: 0.2,
      });
      return normalizeAssessment(typeof raw === 'string' ? JSON.parse(raw) : raw);
    } catch (err) {
      console.error('[TradeFoundations] Full assessment failed:', err);
      return null;
    }
  };

  const persistAssessment = async (a: FullAssessment, markComplete: boolean) => {
    if (!dashboardId) return;
    const scores: ScoreMap = Object.fromEntries(a.dimensions.map(d => [d.dimension, { score: d.score, evidence: d.evidence }]));
    const overall = minScore(scores) ?? 0;
    const evidence = a.dimensions.map(d => `${d.dimension}: ${d.evidence}`).join(' | ');
    const nextProgress = markComplete ? 'completed' : 'started';

    const { error } = await supabase.from('dashboard').update({
      rubric_scores: scores,
      certification_evaluation_score: overall,
      certification_evaluation_evidence: evidence,
      chat_history: JSON.stringify(messages),
      progress: nextProgress,
      updated_at: new Date().toISOString(),
    }).eq('id', dashboardId);
    if (error) throw error;
    setProgress(nextProgress);

    if (user?.id) {
      saveEvaluation(user.id, {
        dashboardId,
        activityType: 'trade_foundations',
        overallScore: overall,
        maxScore: 3,
        evidence,
        criteria: a.dimensions.map(d => ({ key: d.dimension, label: d.dimension, score: d.score, evidence: d.evidence })),
      }).catch(err => console.warn('[TradeFoundations] evaluations dual-write failed:', err));
    }
  };

  const completeSession = async () => {
    const text = reflection.trim();
    if (text.length < 20) return;
    setShowReflection(false);
    setAssessing(true);
    try {
      const result = await runFullAssessment(text);
      if (!result) throw new Error('No assessment');
      const passed = result.dimensions.length > 0 && result.dimensions.every(d => d.score >= 2);
      await persistAssessment(result, passed);
      setAssessment(result);
    } catch {
      setNotice('Could not complete the session. Please try again.');
      setShowReflection(true);
    } finally {
      setAssessing(false);
    }
  };

  const chatMessages: ChatSurfaceMessage[] = messages.map(m => ({ role: m.role, content: m.content }));

  if (phase === 'loading') {
    return <div className="max-w-2xl mx-auto p-6 text-gray-600">Loading your coach…</div>;
  }
  if (phase === 'not-found' || phase === 'error') {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <h1 className="text-xl font-semibold text-gray-900 mb-2">We could not load this page</h1>
        <p className="text-gray-600 mb-4">Please try again in a moment.</p>
        <Link to="/dashboard" className="text-blue-700 underline">Back to your dashboard</Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6 flex flex-col gap-4">
      <header>
        <Link to="/dashboard" className="text-sm text-blue-700 underline">Back to your dashboard</Link>
        <h1 className="mt-3 text-xl font-semibold text-gray-900">{pathwayName}</h1>
        <p className="text-sm text-gray-600 mt-1">A hands-on, step-by-step coach — your progress saves automatically.</p>
      </header>

      <div className="flex flex-wrap gap-2">
        {topics.map(t => (
          <span key={t.topic_number} className="text-xs font-medium px-2.5 py-1 rounded-full border border-gray-300 text-gray-700">
            {t.topic_number}. {t.title}
          </span>
        ))}
      </div>

      {progress === 'completed' ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm font-semibold text-emerald-900">You've completed this foundations course.</p>
          {assessment?.advice && <div className="mt-2 text-sm"><RichMarkdown text={assessment.advice} /></div>}
        </div>
      ) : latestRubric ? (
        <div className="flex flex-wrap gap-3 text-xs text-gray-600">
          {TRADE_RUBRIC_CRITERIA.map(c => {
            const s = latestRubric.scores[c.key]?.score;
            return (
              <span key={c.key}>
                {c.label}: {s != null ? SCORE_LABELS[s] : 'Not yet shown'}
              </span>
            );
          })}
        </div>
      ) : null}

      <ChatSurface
        messages={chatMessages}
        renderAssistant={(content) => <RichMarkdown text={splitTradeRubric(content).text} />}
        submitting={busy}
        transcriptRef={transcriptRef}
        transcriptHeightClassName="h-96"
        value={input}
        onChange={setInput}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
        onSubmit={() => void send()}
        disabled={busy || progress === 'completed'}
        notice={notice && <p role="alert" className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-3">{notice}</p>}
        sessionActions={progress !== 'completed' && (
          <button
            type="button"
            onClick={() => setShowReflection(true)}
            disabled={assessing || messages.length <= 1}
            className="text-sm font-medium px-3 py-1.5 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {assessing ? 'Checking your progress…' : "I'm ready to wrap up"}
          </button>
        )}
      />

      {showReflection && (
        <div className="rounded-lg border border-gray-200 bg-white p-4 flex flex-col gap-2">
          <label htmlFor="reflection" className="text-sm font-medium text-gray-700">
            Before we finish: what's the most important thing you learned, and what will you try first?
          </label>
          <textarea
            id="reflection"
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            rows={3}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
            placeholder="Write a few sentences…"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void completeSession()}
              disabled={reflection.trim().length < 20 || assessing}
              className="px-4 py-2 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-50"
            >
              Submit
            </button>
            <button
              type="button"
              onClick={() => setShowReflection(false)}
              className="px-4 py-2 rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              Keep practicing
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
