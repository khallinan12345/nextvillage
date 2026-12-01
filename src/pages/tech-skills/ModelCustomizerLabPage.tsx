// src/pages/tech-skills/ModelCustomizerLabPage.tsx
//
// Model Customizer Lab — practice for the AI Model Customizer / Fine-Tuner
// pathway. Real weight-level fine-tuning (training data, GPU jobs) isn't
// realistic for this audience, so this practices the lightweight version
// that actually matters here: adapting an AI assistant's behavior with a
// system prompt (plus optional few-shot examples) for a specific local
// audience — exactly the pathway's own framing ("local language, crops, or
// business needs"). No new backend: reuses chatText() against the same
// /api/chat path CoworkPage.tsx already uses for its own agent builder.
//
// Progress: generic `dashboard` row (activity = MODEL_CUSTOMIZER_ACTIVITY),
// same convention as TeamSoftwareDevelopmentPage — rubric_scores holds the
// chosen scenario + the learner's draft prompt so a refresh doesn't lose
// work.

import React, { useEffect, useState, useCallback } from 'react';
import Navbar from '../../components/layout/Navbar';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../hooks/useAuth';
import { chatText } from '../../lib/chatClient';
import { Sprout, Store, Languages, Loader2, Play, Link2 } from 'lucide-react';

const MODEL_CUSTOMIZER_ACTIVITY = 'model_customizer_lab';

const BASELINE_PROMPT = 'You are a generic, general-purpose AI assistant. Answer helpfully and concisely.';

interface Scenario {
  id: string;
  icon: React.ElementType;
  title: string;
  description: string;
  questions: string[];
}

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

const ModelCustomizerLabPage: React.FC = () => {
  const { user } = useAuth();
  const [dashboardRowId, setDashboardRowId] = useState<string | null>(null);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState('');
  const [results, setResults] = useState<RunResult[] | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [reflection, setReflection] = useState('');
  const [reflectionError, setReflectionError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const scenario = SCENARIOS.find(s => s.id === scenarioId) ?? null;

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('dashboard')
        .select('id, progress, rubric_scores')
        .eq('user_id', user.id).eq('activity', MODEL_CUSTOMIZER_ACTIVITY).limit(1).maybeSingle();
      if (cancelled) return;
      if (data) {
        setDashboardRowId(data.id);
        if (data.progress === 'completed') setCompleted(true);
        const saved = data.rubric_scores as { scenario?: string; custom_prompt?: string } | null;
        if (saved?.scenario) setScenarioId(saved.scenario);
        if (saved?.custom_prompt) setCustomPrompt(saved.custom_prompt);
        return;
      }
      const { data: inserted } = await supabase.from('dashboard')
        .insert({ user_id: user.id, activity: MODEL_CUSTOMIZER_ACTIVITY, progress: 'started' })
        .select('id').single();
      if (!cancelled && inserted) setDashboardRowId(inserted.id);
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  const saveDraft = useCallback(async (nextScenarioId: string | null, nextPrompt: string) => {
    if (!dashboardRowId) return;
    await supabase.from('dashboard').update({
      rubric_scores: { scenario: nextScenarioId, custom_prompt: nextPrompt },
    }).eq('id', dashboardRowId);
  }, [dashboardRowId]);

  const pickScenario = (id: string) => {
    setScenarioId(id);
    setResults(null);
    setRunError(null);
    saveDraft(id, customPrompt);
  };

  const onPromptChange = (value: string) => {
    setCustomPrompt(value);
    saveDraft(scenarioId, value);
  };

  const runComparison = async () => {
    if (!scenario || !customPrompt.trim() || running) return;
    setRunning(true);
    setRunError(null);
    setResults(scenario.questions.map(q => ({ question: q, baseline: null, custom: null })));

    try {
      const next: RunResult[] = [];
      for (const question of scenario.questions) {
        const [baseline, custom] = await Promise.all([
          chatText({ messages: [{ role: 'user', content: question }], system: BASELINE_PROMPT, max_tokens: 300, page: 'model-customizer-lab' }),
          chatText({ messages: [{ role: 'user', content: question }], system: customPrompt, max_tokens: 300, page: 'model-customizer-lab' }),
        ]);
        next.push({ question, baseline, custom });
        setResults([...next, ...scenario.questions.slice(next.length).map(q => ({ question: q, baseline: null, custom: null }))]);
      }
    } catch (err: any) {
      setRunError(err?.message || 'Something went wrong running the comparison. Please try again.');
    } finally {
      setRunning(false);
    }
  };

  const submitReflection = async () => {
    const v = reflection.trim();
    if (v.length < 15) {
      setReflectionError('Give a little more detail — what did you change, and what difference did it make?');
      return;
    }
    setReflectionError(null);
    setCompleted(true);
    if (dashboardRowId) {
      await supabase.from('dashboard').update({
        progress: 'completed',
        rubric_scores: { scenario: scenarioId, custom_prompt: customPrompt, reflection: v },
      }).eq('id', dashboardRowId);
    }
  };

  return (
    <div className="min-h-screen" style={{ background: '#0d1117' }}>
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-2">
          <Sprout size={28} className="text-emerald-400" />
          <h1 className="text-2xl font-bold text-white">Model Customizer Lab</h1>
        </div>
        <p className="text-sm text-gray-400 mb-6 max-w-2xl">
          Real fine-tuning retrains a model's weights — it needs training data and a GPU budget this platform
          doesn't assume you have. What actually works at this scale is customizing a model's <em>behavior</em> with
          a system prompt, the same lever the Agent Engineer pathway calls "the agent's brain." Pick a real local
          audience below, write a system prompt for them, and see whether it actually helped.
        </p>

        {!scenario && (
          <div className="grid grid-cols-1 gap-3 mb-6">
            {SCENARIOS.map(s => {
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  onClick={() => pickScenario(s.id)}
                  className="text-left rounded-xl border border-gray-800 p-4 bg-gray-950 hover:border-emerald-500 transition-colors"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Icon size={18} className="text-emerald-400" />
                    <span className="text-sm font-bold text-white">{s.title}</span>
                  </div>
                  <p className="text-xs text-gray-500">{s.description}</p>
                </button>
              );
            })}
          </div>
        )}

        {scenario && (
          <>
            <div className="rounded-xl border border-gray-800 p-4 bg-gray-950 mb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <scenario.icon size={18} className="text-emerald-400" />
                  <span className="text-sm font-bold text-white">{scenario.title}</span>
                </div>
                <button
                  onClick={() => { setScenarioId(null); setResults(null); }}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-300"
                >
                  Change scenario
                </button>
              </div>
              <p className="text-xs text-gray-500 mb-3">{scenario.description}</p>
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 mb-1">Baseline (fixed)</p>
                <p className="text-xs text-gray-400">{BASELINE_PROMPT}</p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-800 p-4 bg-gray-950 mb-4">
              <p className="text-sm font-bold text-white mb-2">Your customized system prompt</p>
              <p className="text-xs text-gray-500 mb-2">
                Write the system prompt you'd give an assistant built for this exact audience. Consider including
                1-2 worked examples of an ideal answer — that's the few-shot technique from the foundations course.
              </p>
              <textarea
                value={customPrompt}
                onChange={e => onPromptChange(e.target.value)}
                rows={8}
                placeholder="You are..."
                className="w-full rounded-lg border border-gray-700 bg-gray-900 text-white text-sm p-3 font-mono"
              />
              <button
                onClick={runComparison}
                disabled={!customPrompt.trim() || running}
                className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {running ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                {running ? 'Running...' : 'Run the comparison'}
              </button>
              {runError && <p className="mt-2 text-sm font-semibold text-red-400">{runError}</p>}
            </div>

            {results && (
              <div className="space-y-4 mb-6">
                {results.map((r, i) => (
                  <div key={i} className="rounded-xl border border-gray-800 p-4 bg-gray-950">
                    <p className="text-sm font-semibold text-white mb-3">{r.question}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-gray-800 bg-gray-900 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500 mb-1">Generic assistant</p>
                        {r.baseline === null
                          ? <Loader2 size={14} className="animate-spin text-gray-500" />
                          : <p className="text-xs text-gray-300 whitespace-pre-wrap">{r.baseline}</p>}
                      </div>
                      <div className="rounded-lg border border-emerald-800 bg-emerald-950/30 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-400 mb-1">Your customized assistant</p>
                        {r.custom === null
                          ? <Loader2 size={14} className="animate-spin text-gray-500" />
                          : <p className="text-xs text-gray-200 whitespace-pre-wrap">{r.custom}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {results && results.every(r => r.custom !== null) && !completed && (
              <div className="rounded-xl border border-cyan-800 bg-cyan-950/20 p-4">
                <label className="mb-2 flex items-center gap-2 text-sm font-bold text-cyan-200">
                  <Link2 size={16} />
                  What did you change, and what difference did it actually make for this audience?
                </label>
                <textarea
                  value={reflection}
                  onChange={e => setReflection(e.target.value)}
                  rows={3}
                  placeholder="e.g. I told it to answer in Pidgin and to assume the customer already tried the obvious fix..."
                  className="w-full rounded-lg border border-cyan-700 bg-gray-900 text-white text-sm p-3"
                />
                <button
                  onClick={submitReflection}
                  className="mt-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-700"
                >
                  Submit
                </button>
                {reflectionError && <p className="mt-2 text-sm font-semibold text-red-400">{reflectionError}</p>}
              </div>
            )}

            {completed && (
              <div className="rounded-xl border border-green-800 bg-green-950/20 p-4">
                <p className="font-bold text-green-300">Nice work.</p>
                <p className="mt-1 text-sm text-green-400">
                  You customized a model's behavior for a real local audience and measured whether it actually
                  helped — the same core loop a model customizer does on the job, just without the training budget.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ModelCustomizerLabPage;
