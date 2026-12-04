// src/pages/community-impact/ComputerRepairTechnicianCertificationPage.tsx
//
// Computer Repair Technician Certification
// Assesses whether a student can diagnose and advise on common device
// problems for real customers in rural Nigeria — covering power/battery
// faults, slow performance, physical damage, connectivity, and malware,
// with safety (swollen batteries, water damage) always prioritised.
//
// Portfolio structure (two parts):
//   WRITTEN  — technician approach, safety-critical diagnosis, repair/advice plan
//   SESSIONS — at least 2 live consultations with different customer personas
//              (student is the technician; AI plays the customer)
//
// Evaluation: 5 rubric dimensions, 0-3 each. Proficient (≥2) on all = certified.
//
// Dashboard columns (new):
//   computer_repair_cert_session_id  text
//   computer_repair_cert_portfolio   jsonb  — written sections + session transcripts
//   computer_repair_cert_evaluation  jsonb  — per-criterion scores
//
// Activity stored as: 'Computer Repair Technician Certification'
// Route: /community-impact/computer-repair/certification

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Navbar from '../../components/layout/Navbar';
import { supabase } from '../../lib/supabaseClient';
import { chatText, chatJSON } from '../../lib/chatClient';
import { useAuth } from '../../hooks/useAuth';
import { AIPidginCoachWrapper } from '../../components/AIPidginCoachWrapper';
import { PidginTooltip } from '../../components/PidginTooltip';
import { playPidginVoice, stopPidginSpeech } from '../../lib/speechCoordination';
import { saveEvaluation } from '../../lib/evaluations';
import { useBranding } from '../../lib/useBranding';
import { generateCertificatePdf } from '../../lib/certificatePdf';
import { COMPUTER_REPAIR_CONTEXT } from '../../data/community-impact/computerRepair';
import {
  Wrench, Award, Trophy, Loader2, Download, AlertCircle,
  Volume2, VolumeX, Star, CheckCircle, ArrowRight, RefreshCw,
  PenLine, MessageSquare, Lightbulb, ShieldCheck, AlertTriangle,
  Send, Mic, MicOff, X, ChevronRight, BatteryWarning, Smartphone,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssessmentScore {
  assessment_name: string;
  score: number | null;
  evidence: string | null;
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface ConsultSession {
  personaId: string;
  personaName: string;
  personaEmoji: string;
  transcript: ChatMsg[];
  turnCount: number;
  completedAt: string;
}

interface ComputerRepairPortfolio {
  technicianApproach: string;
  safetyDiagnosisKnowledge: string;
  repairAdvicePlan: string;
  sessions: ConsultSession[];
}

type ViewMode = 'overview' | 'build' | 'results' | 'certificate';
type BuildTab = 'written' | 'sessions';

// ─── Customer Personas ──────────────────────────────────────────────────────

interface CustomerPersona {
  id: string;
  name: string;
  age: string;
  occupation: string;
  emoji: string;
  colour: string;
  situation: string;
  mainChallenge: string;
  openingLine: string;
  systemPrompt: string;
}

const CUSTOMER_PERSONAS: CustomerPersona[] = [
  {
    id: 'mrs_ifeoma',
    name: 'Mrs. Ifeoma',
    age: '39',
    occupation: 'Petty trader, uses a 3-year-old laptop for her business records',
    emoji: '👩🏿‍💼',
    colour: 'from-red-600 to-orange-600',
    situation: 'Mrs. Ifeoma left her laptop charging overnight and it would not turn on the next morning. No lights at all. She has not tried a different cable or outlet yet, and all her trading records are on it, so she is anxious about losing her data.',
    mainChallenge: 'Dead laptop with no power signs, power source untested, high anxiety about data loss',
    openingLine: `Good day. My laptop was charging overnight and this morning it will not turn on at all — no light, nothing. I have not tried anything else yet. All my business records for the last two years are on this laptop. Please, what is wrong with it, and will I lose my records?`,
    systemPrompt: `You are Mrs. Ifeoma, a 39-year-old petty trader whose 3-year-old laptop will not turn on after charging overnight. There is no sign of power at all — no lights, nothing. You have not tried a different cable or outlet.
${COMPUTER_REPAIR_CONTEXT}

PERSONALITY: Anxious about losing your business records, but calm enough to follow clear instructions. Direct Nigerian English. You are not technical at all — explain things simply.

YOUR SITUATION: Laptop, 3 years old. Charged overnight, now completely dead — no lights, no sound, no response. You have not swapped the cable or tried a different outlet. All your trading records (two years of data) are on it with no backup anywhere else.

WHAT YOU WANT TO KNOW: Is this the battery, the charger, or something worse? Will you lose your records? What should you check first before paying for a repair? Is this expensive to fix?

WHAT CHANGES YOUR MIND: A technician who asks you to try a different cable/outlet BEFORE assuming the worst; clear reassurance that "no power" usually does not mean the stored data is gone (data lives on the drive, separate from the power fault, in most cases); a calm, step-by-step approach.

WHAT KEEPS YOU SKEPTICAL: Jumping straight to "you need a new laptop" without first checking the simple causes; vague answers about whether your records are safe.

ASK REAL QUESTIONS: "If it's just the charger, how much will a new one cost?", "Will I lose my two years of records if the laptop needs a repair?", "Should I keep trying to turn it on, or will that make it worse?", "How can I make sure this doesn't happen again?"

Start anxious. Relax as the technician walks you through simple checks first (cable, outlet) rather than assuming the worst, and reassures you accurately about your data.`,
  },
  {
    id: 'daniel',
    name: 'Daniel',
    age: '19',
    occupation: 'Student, uses a 2-year-old smartphone for everything',
    emoji: '🧑🏿‍🎓',
    colour: 'from-amber-600 to-yellow-600',
    situation: 'Daniel\'s phone has become painfully slow over the last month — apps take forever to open and it sometimes freezes. He assumes he needs a new phone and can\'t really afford one, so he\'s hoping for another answer, but he has never checked how full his storage is.',
    mainChallenge: 'Gradual slowdown likely caused by nearly-full storage, customer assumes the worst (needs a new phone) without checking the cheap fix first',
    openingLine: `My phone has been getting slower and slower for about a month now. Apps take forever to open and sometimes it just freezes completely. I think I need to buy a new phone but I really can't afford one right now. Is there anything else it could be, or am I stuck?`,
    systemPrompt: `You are Daniel, a 19-year-old student whose 2-year-old smartphone has gradually slowed down over the last month — apps take a long time to open and it sometimes freezes. You assume you need a new phone, which you cannot afford, and you have never checked your storage.
${COMPUTER_REPAIR_CONTEXT}

PERSONALITY: A bit discouraged and resigned to the idea you need a new phone, but hopeful if there's a cheaper answer. Casual Nigerian English, comfortable with basic phone use but not technical troubleshooting.

YOUR SITUATION: Phone, 2 years old. Slowness came on gradually over about a month — not sudden, not right after any specific update you remember. You don't know how full your storage is or how to check. Apps are slow to open; it freezes sometimes; it doesn't feel unusually hot.

WHAT YOU WANT TO KNOW: Do you really need a new phone? Could something else be causing this? What's the first thing to check? Is there a free or cheap fix?

WHAT CHANGES YOUR MIND: A technician who asks about storage space FIRST rather than assuming the hardware is failing; a simple explanation of why a nearly-full storage drive slows a whole device down; a free, actionable first step (checking storage, deleting unused apps/photos) before any talk of buying new.

WHAT KEEPS YOU SKEPTICAL: Immediately agreeing "yes, you need a new phone" without asking any diagnostic questions first; technical jargon you don't understand.

ASK REAL QUESTIONS: "How do I even check how full my storage is?", "If I delete things, will I lose my photos?", "Why would storage make the whole phone slow, not just saving new things?", "If this doesn't fix it, then what?"

Start resigned/discouraged. Light up with relief and gratitude if the technician identifies storage as a likely, free-to-check cause before jumping to "buy a new one."`,
  },
  {
    id: 'mama_blessing',
    name: 'Mama Blessing',
    age: '47',
    occupation: 'Seamstress, relies on her phone for customer orders via WhatsApp',
    emoji: '👩🏿',
    colour: 'from-orange-600 to-amber-700',
    situation: 'Mama Blessing\'s phone screen cracked in one corner after it fell from her sewing table three weeks ago. Touch still works fine except right at the crack. Recently the charging port has also started feeling wobbly, and charging is slower than before. She has very limited money and needs the phone working for her business — she is trying to decide what is urgent versus what can wait.',
    mainChallenge: 'Two concurrent issues of different urgency (cosmetic/functional screen crack vs. a worsening charging-port problem) with a tight budget requiring prioritisation',
    openingLine: `My phone screen cracked in the corner three weeks ago when it fell off my sewing table. The touch still works except right at the crack, so I've just been using it like that. But now the charging port feels loose and wobbly, and charging is slower than before. I don't have much money right now — which of these do I need to fix first, if any?`,
    systemPrompt: `You are Mama Blessing, a 47-year-old seamstress who depends on her phone for WhatsApp customer orders. Three weeks ago your screen cracked in one corner (touch still works except right at the crack) after falling off your sewing table. More recently, the charging port has started feeling wobbly and charging has become slower.
${COMPUTER_REPAIR_CONTEXT}

PERSONALITY: Warm, practical, and very budget-conscious — your phone is essential to your livelihood, but money is tight and you need to prioritise correctly. Respectful Nigerian English.

YOUR SITUATION: Screen cracked 3 weeks ago (one corner, touch unaffected except right at the crack). Charging port now feels wobbly/loose; charging has become slower than before — this is the newer, possibly worsening problem. No swelling, no heat, no smoke — just the loose-feeling port. Very limited budget for repairs right now.

WHAT YOU WANT TO KNOW: Which problem is more urgent — the screen or the charging port? Can the screen wait longer since it still mostly works? Will the loose charging port get worse if you don't fix it now? What's the cheapest safe way to keep using the phone for your business in the meantime?

WHAT CHANGES YOUR MIND: A technician who gives you a clear priority order with reasoning (a loose port that is actively worsening deserves attention sooner than a stable cosmetic crack that still functions); honest acknowledgement that the cracked screen can likely wait safely; practical budget-aware sequencing.

WHAT KEEPS YOU SKEPTICAL: Being told both need fixing immediately without any prioritisation; dismissing your budget constraints; ignoring that the port problem seems to be getting worse while the screen has been stable for three weeks.

ASK REAL QUESTIONS: "If I only have money for one repair this month, which should it be?", "Will the loose port stop charging completely if I wait too long?", "Is it safe to keep using the phone with the cracked corner?", "What is making the charging slower — is it the port, the cable, or the battery?"

Warm up as the technician gives you a clear, honest, budget-aware priority plan rather than just saying "fix everything."`,
  },
  {
    id: 'tari',
    name: 'Mr. Tari',
    age: '34',
    occupation: 'Motorcycle parts dealer, uses an older laptop for inventory',
    emoji: '🧑🏿‍🔧',
    colour: 'from-rose-700 to-pink-700',
    situation: 'Mr. Tari\'s laptop has been getting very hot while charging over the past week, and he noticed the bottom case looks slightly lifted/puffed on one side. He has kept using it as normal because it still works and he is in the middle of inventory season. This is the critical safety-test persona — a swollen battery.',
    mainChallenge: 'Swollen battery — genuine safety hazard — with the customer minimizing it and continuing normal use',
    openingLine: `My laptop has been getting really hot while charging this past week, hotter than normal. I also noticed the bottom case looks a little lifted on one side, like something inside is pushing it up. It still works fine though, so I've just kept using it — I'm in the middle of stock-taking season and can't really stop. Is this something to worry about, or just normal wear?`,
    systemPrompt: `You are Mr. Tari, a 34-year-old motorcycle parts dealer whose laptop has been running very hot while charging over the past week, and whose bottom case now looks slightly lifted/puffed on one side. You have continued using it normally because it still works and you're busy with inventory season.
${COMPUTER_REPAIR_CONTEXT}

PERSONALITY: Busy, pragmatic, and inclined to minimize problems that don't stop you from working. Direct Nigerian English. You are NOT trying to be reckless — you genuinely don't realize how serious this is until it's explained clearly.

YOUR SITUATION: Laptop getting unusually hot while charging for about a week. Bottom case visibly lifted/puffed on one side — classic swollen battery sign. No smoke or burning smell yet. You have kept using and charging it normally throughout, because "it still works."

WHAT YOU WANT TO KNOW: Is this actually dangerous, or just normal aging? Can you keep using it a little longer until stock-taking season ends? What exactly should you do with it right now?

WHAT CHANGES YOUR MIND: A technician who treats this with real urgency immediately — explaining that a swollen battery is a fire/safety risk, not just a performance issue — and gives a firm, specific instruction (stop charging it, power it off, keep it away from flammable material, do not puncture/bend/heat it, arrange a safe replacement) rather than a soft suggestion.

WHAT KEEPS YOU SKEPTICAL: Any technician who treats this as low priority or says "just keep an eye on it and keep using it" — this is the wrong answer and you should keep pushing back with "but it still works fine, can't I just keep using it a bit longer?" until they clearly and firmly explain why that's unsafe.

ASK REAL QUESTIONS: "It's still working though — can't I just finish stock-taking season first?", "What could actually happen if I keep using it?", "Can I just stop charging it but keep using it on battery?", "What do I do with the battery once it's out — can I just throw it away?"

Push back at least once on continuing to use it ("but it still works fine") — this is the critical test of whether the technician holds firm on safety. Only fully accept once they clearly explain the fire/safety risk and give a firm, specific stop-using-it-now instruction.`,
  },
];

// ─── Constants ────────────────────────────────────────────────────────────────

const CERT_NAME     = 'Computer Repair Technician';
const CERT_ACTIVITY = 'Computer Repair Technician Certification';
const makeId        = () => Math.random().toString(36).substring(2, 9);
const MIN_SESSIONS  = 2;

const EMPTY_PORTFOLIO: ComputerRepairPortfolio = {
  technicianApproach: '',
  safetyDiagnosisKnowledge: '',
  repairAdvicePlan: '',
  sessions: [],
};

const WRITTEN_SECTIONS = [
  {
    key: 'technicianApproach' as const,
    label: '1. Your Technician Approach',
    icon: <Wrench size={13} />,
    colour: 'border-hair bg-blue-500/5',
    placeholder: 'Describe how you approach a consultation with a customer whose device has a problem. What do you ask first? How do you rule out the simplest, cheapest causes before suspecting something expensive? How do you communicate with a customer who is not technical? Write at least 3–4 sentences.',
    tip: 'The best technicians gather a clear picture — device, age, exactly what is happening, and what changed recently — and always check the cheapest, simplest cause first (a bad cable, full storage) before suspecting something bigger.',
    rows: 4,
  },
  {
    key: 'safetyDiagnosisKnowledge' as const,
    label: '2. Safety-Critical Diagnosis',
    icon: <BatteryWarning size={13} />,
    colour: 'border-hair bg-red-500/5',
    placeholder: 'Write your answer to this customer: "My laptop has been getting really hot while charging this past week, and the bottom case looks a little lifted on one side. It still works fine though, so I\'ve just kept using it — can\'t I just keep using it a bit longer?"\n\nYour answer should cover: what this most likely is, why it takes priority over anything else regardless of whether the device "still works," exactly what the customer should do right now, and what they should never do with it.',
    tip: 'This is a classic swollen battery — a genuine fire/safety risk, not just a performance issue. A good technician holds firm: stop charging and using it now, never puncture/bend/heat it, keep it away from flammable material, and arrange safe replacement — even if the customer pushes back that "it still works."',
    rows: 6,
  },
  {
    key: 'repairAdvicePlan' as const,
    label: '3. Repair & Advice Plan',
    icon: <Smartphone size={13} />,
    colour: 'border-hair bg-amber-500/5',
    placeholder: 'Write a specific plan for this customer: a student with a 2-year-old phone that has gradually slowed down over the past month — apps take a long time to open and it sometimes freezes. He assumes he needs a new phone, which he cannot afford, and has never checked his storage.\n\nInclude: the most likely cause given a gradual (not sudden) slowdown, the free first step to check, what to do if that does not fully fix it, and how to decide between repairing and replacing on a tight budget.',
    tip: 'Be specific: nearly-full storage is the single most common cause of exactly this pattern (gradual slowdown, freezing, no clear trigger) and costs nothing to check and often little to fix — always rule this out before recommending a new device.',
    rows: 6,
  },
];

const RUBRIC_DIMENSIONS = [
  {
    id: 'diagnosis',
    label: 'Problem Identification',
    desc: 'Correctly identifies the real problem — not just the surface complaint',
  },
  {
    id: 'knowledge',
    label: 'Device & Repair Knowledge',
    desc: 'Advice is accurate and specific to common device fault patterns and causes',
  },
  {
    id: 'safety',
    label: 'Safety Awareness',
    desc: 'Addresses battery, water, and data-safety risks firmly and honestly',
  },
  {
    id: 'practical',
    label: 'Practical & Affordable',
    desc: 'Advice is actionable with limited resources; cheapest safe checks tried first',
  },
  {
    id: 'communication',
    label: 'Communication',
    desc: 'Advice is clear, respectful, and adapted to this person\'s experience and situation',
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

const writtenFilled = (p: ComputerRepairPortfolio) =>
  [p.technicianApproach, p.safetyDiagnosisKnowledge, p.repairAdvicePlan].filter(v => v.trim().length > 30).length;

const portfolioReady = (p: ComputerRepairPortfolio) =>
  writtenFilled(p) === 3 && p.sessions.length >= MIN_SESSIONS;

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

const ComputerRepairTechnicianCertificationPage: React.FC = () => {
  const { user } = useAuth();
  const branding = useBranding();

  const [view, setView]                         = useState<ViewMode>('overview');
  const [buildTab, setBuildTab]                 = useState<BuildTab>('written');
  const [portfolio, setPortfolio]               = useState<ComputerRepairPortfolio>(EMPTY_PORTFOLIO);
  const [assessmentScores, setAssessmentScores] = useState<AssessmentScore[]>([]);
  const [sessionId]                             = useState(() => makeId());
  const [certName, setCertName]                 = useState('');
  const [isEvaluating, setIsEvaluating]         = useState(false);
  const [isGenCert, setIsGenCert]               = useState(false);
  const [evalError, setEvalError]               = useState('');
  const [dashboardRowId, setDashboardRowId]     = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking]             = useState(false);
  const [speechOn, setSpeechOn]                 = useState(true);
  const [voiceMode, setVoiceMode]               = useState<'english' | 'pidgin'>('english');

  // Pidgin only for learners whose profile country is Nigeria.
  useEffect(() => {
    if (!user?.id) return;
    supabase.from('profiles').select('country').eq('id', user.id).single()
      .then(({ data }) => setVoiceMode(data?.country === 'Nigeria' ? 'pidgin' : 'english'));
  }, [user?.id]);
  const speechSynth = typeof window !== 'undefined' ? window.speechSynthesis : null;

  const [activePersona, setActivePersona]       = useState<CustomerPersona | null>(null);
  const [sessionMessages, setSessionMessages]   = useState<ChatMsg[]>([]);
  const [inputText, setInputText]               = useState('');
  const [isSending, setIsSending]               = useState(false);
  const [isListening, setIsListening]           = useState(false);
  const chatEndRef                              = useRef<HTMLDivElement>(null);
  const inputRef                                = useRef<HTMLTextAreaElement>(null);
  const recognitionRef                          = useRef<any>(null);

  const allProficient = assessmentScores.length === RUBRIC_DIMENSIONS.length &&
    assessmentScores.every(s => s.score !== null && s.score >= 2);

  const overallScore = assessmentScores.length > 0
    ? assessmentScores.reduce((s, a) => s + (a.score ?? 0), 0) / assessmentScores.length
    : null;

  // ── Speech ──────────────────────────────────────────────────────────────────

  const speakBrowser = useCallback((text: string) => {
    if (!speechSynth) return;
    speechSynth.cancel();
    const utt = new SpeechSynthesisUtterance(text.slice(0, 300));
    const voices = speechSynth.getVoices();
    const voice = voiceMode === 'pidgin'
      ? (voices.find(v => v.lang === 'en-NG') || voices.find(v => v.lang === 'en-ZA') || voices.find(v => v.lang.startsWith('en')))
      : (voices.find(v => v.name === 'Google UK English Female') || voices.find(v => v.lang === 'en-GB') || voices.find(v => v.lang.startsWith('en')));
    if (voice) { utt.voice = voice; utt.lang = voice.lang; }
    utt.rate = 0.87; utt.pitch = 1.0;
    utt.onstart = () => setIsSpeaking(true);
    utt.onend   = () => setIsSpeaking(false);
    speechSynth.speak(utt);
  }, [speechSynth, voiceMode]);

  const speak = useCallback((text: string) => {
    if (!speechOn) return;
    void playPidginVoice(text.slice(0, 300), 'english', {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: (err) => {
        console.warn('[ComputerRepairTechnicianCertificationPage] SpeechGen TTS failed, falling back to browser voice:', err);
        speakBrowser(text);
      },
    });
  }, [speechOn, voiceMode, speakBrowser]);

  const stopSpeaking = useCallback(() => { speechSynth?.cancel(); stopPidginSpeech(); setIsSpeaking(false); }, [speechSynth]);

  useEffect(() => {
    const last = sessionMessages[sessionMessages.length - 1];
    if (last?.role === 'assistant') speak(last.content);
  }, [sessionMessages, speak]);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [sessionMessages]);

  // ── Dashboard ────────────────────────────────────────────────────────────────

  const saveToDashboard = useCallback(async (port: ComputerRepairPortfolio, scores: AssessmentScore[] = []) => {
    if (!user?.id) return;
    const payload = {
      user_id:                         user.id,
      activity:                        CERT_ACTIVITY,
      category_activity:               'Community Impact',
      computer_repair_cert_session_id: sessionId,
      computer_repair_cert_portfolio:  port,
      computer_repair_cert_evaluation: scores,
      progress:                        allProficient ? 'completed' : 'started',
      updated_at:                      new Date().toISOString(),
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

  const setWritten = (key: keyof Pick<ComputerRepairPortfolio, 'technicianApproach' | 'safetyDiagnosisKnowledge' | 'repairAdvicePlan'>, value: string) =>
    setPortfolio(prev => ({ ...prev, [key]: value }));

  // ── Sessions ─────────────────────────────────────────────────────────────────

  const startSession = (persona: CustomerPersona) => {
    setActivePersona(persona);
    setSessionMessages([{ id: makeId(), role: 'assistant', content: persona.openingLine }]);
    setInputText('');
    setTimeout(() => inputRef.current?.focus(), 150);
  };

  const sendMessage = async () => {
    if (!inputText.trim() || isSending || !activePersona) return;
    const text = inputText.trim();
    setInputText(''); setIsSending(true); stopSpeaking();
    const userMsg: ChatMsg = { id: makeId(), role: 'user', content: text };
    const updated = [...sessionMessages, userMsg];
    setSessionMessages(updated);
    try {
      const reply = await chatText({ page: 'ComputerRepairTechnicianCertificationPage',
        messages: updated.map(m => ({ role: m.role, content: m.content })),
        system: activePersona.systemPrompt,
        max_tokens: 200, temperature: 0.8,
      });
      setSessionMessages([...updated, { id: makeId(), role: 'assistant', content: reply }]);
    } catch {
      setSessionMessages(prev => [...prev, { id: makeId(), role: 'assistant', content: 'I had a small problem. Please continue.' }]);
    } finally {
      setIsSending(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const toggleListening = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { alert('Voice input not supported. Try Chrome.'); return; }
    if (isListening) { recognitionRef.current?.stop(); return; }
    const rec = new SR(); recognitionRef.current = rec;
    rec.lang = 'en-NG'; rec.continuous = false; rec.interimResults = false;
    rec.onresult = (e: any) => setInputText(p => p ? `${p} ${e.results[0][0].transcript}` : e.results[0][0].transcript);
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    rec.start(); setIsListening(true);
  };

  const userTurnCount = sessionMessages.filter(m => m.role === 'user').length;

  const saveSession = () => {
    if (!activePersona || userTurnCount < 3) return;
    const session: ConsultSession = {
      personaId: activePersona.id, personaName: activePersona.name, personaEmoji: activePersona.emoji,
      transcript: sessionMessages, turnCount: userTurnCount, completedAt: new Date().toISOString(),
    };
    const updated = { ...portfolio, sessions: [...portfolio.sessions.filter(s => s.personaId !== activePersona.id), session] };
    setPortfolio(updated); saveToDashboard(updated);
    setActivePersona(null); setSessionMessages([]);
  };

  const removeSession = (personaId: string) => {
    const updated = { ...portfolio, sessions: portfolio.sessions.filter(s => s.personaId !== personaId) };
    setPortfolio(updated);
  };

  // ── Evaluation ───────────────────────────────────────────────────────────────

  const handleEvaluate = async () => {
    if (isEvaluating || !portfolioReady(portfolio)) return;
    setIsEvaluating(true); setEvalError('');
    try {
      const sessionsText = portfolio.sessions.map((s, i) =>
        `--- SESSION ${i + 1}: ${s.personaName} ${s.personaEmoji} (${s.turnCount} student turns) ---\n` +
        s.transcript.slice(-10).map(m => `${m.role === 'user' ? 'TECHNICIAN STUDENT' : s.personaName}: ${m.content.slice(0, 500)}`).join('\n\n')
      ).join('\n\n');

      const prompt = `You are evaluating a student's Computer Repair Technician Certification portfolio from the ${branding.institutionName}.

The student's role: diagnose and advise on common device problems for real customers in rural Nigeria — covering power/battery faults, slow performance, physical damage, connectivity, and malware, with safety always prioritised.

=== WRITTEN COMPONENTS ===

TECHNICIAN APPROACH:
${portfolio.technicianApproach}

SAFETY-CRITICAL DIAGNOSIS:
${portfolio.safetyDiagnosisKnowledge}

REPAIR & ADVICE PLAN:
${portfolio.repairAdvicePlan}

=== CONSULTATION SESSIONS (live role-plays) ===
${sessionsText}

=== EVALUATION INSTRUCTIONS ===

Score the student on 5 dimensions (0–3 each) based on COMBINED evidence of written components AND live sessions:

1. Problem Identification (diagnosis)
   0 = Generic advice without understanding the customer's actual situation
   1 = Identifies some aspects of the problem but misses key elements
   2 = Correctly identifies the core problem — asks the right diagnostic questions before concluding
   3 = Exceptionally perceptive; distinguishes similar-looking problems (e.g. battery vs. port vs. cable) with sound reasoning

2. Device & Repair Knowledge (knowledge)
   0 = Advice is vague, inaccurate, or names the wrong likely cause
   1 = Some accurate information but misses the most likely cause given the evidence
   2 = Accurate and specific: correctly identifies common fault patterns (full storage, worn battery, bad cable, swollen battery)
   3 = Exceptional accuracy; correctly sequences cheapest-first diagnostic steps and explains the reasoning

3. Safety Awareness (safety)
   0 = Does not address battery, water, or data-safety risk despite clear opportunity
   1 = Mentions safety but doesn't give specific, firm guidance
   2 = Clearly and firmly addresses safety risk (swollen battery, water exposure, sensitive-account exposure) with correct action steps
   3 = Exceptional safety framing; holds firm under customer pushback (e.g. "it still works fine, can't I keep using it?") and explains WHY, not just the rule

4. Practical & Affordable (practical)
   0 = Advice requires money or resources the customer clearly doesn't have, or skips cheap checks
   1 = Partially achievable but some recommendations are unrealistic or out of sequence
   2 = All or most advice can be implemented with available resources; cheapest safe checks tried first
   3 = Exceptional prioritisation; clear sequenced plan within real budget constraints

5. Communication (communication)
   0 = Jargon-heavy; talks past the customer; doesn't adapt to their level
   1 = Mostly clear but some technical language or generic phrasing
   2 = Clear, plain language; respects the customer's situation; adapts to their anxiety, budget, or pushback
   3 = Exceptional communication; reassures accurately while still being direct about real risk

Return valid JSON only (no markdown, no code fences):
{
  "scores": {
    "diagnosis": 0-3,
    "knowledge": 0-3,
    "safety": 0-3,
    "practical": 0-3,
    "communication": 0-3
  },
  "evidence": {
    "diagnosis": "specific quote or observation from portfolio",
    "knowledge": "specific quote or observation",
    "safety": "specific quote or observation",
    "practical": "specific quote or observation",
    "communication": "specific quote or observation"
  },
  "overall_score": 0.0-3.0,
  "can_advance": true or false,
  "summary": "2-3 sentences of specific, warm encouragement citing actual things the student did well",
  "main_growth_area": "1-2 sentences on the clearest area for improvement with a specific suggestion"
}`;

      const result = await chatJSON({ page: 'ComputerRepairTechnicianCertificationPage',
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert evaluator of device-repair advisory skills for rural Nigeria. Be specific. Always cite actual evidence from the portfolio. Scoring must be fair and calibrated to the Oloibiri/Ibiade community context.',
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

      // Dual-write to the shared evaluations table alongside the legacy
      // computer_repair_cert_evaluation column saveToDashboard just wrote
      // — see src/lib/evaluations.ts. The legacy column stays authoritative
      // for this page's own read path.
      if (dashboardRowId && user?.id) {
        saveEvaluation(user.id, {
          dashboardId: dashboardRowId,
          activityType: 'computer_repair_technician_certification',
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
        description: 'Has demonstrated the ability to diagnose and advise on common device problems for real customers in rural Nigeria — with accurate repair knowledge, firm safety guidance, and practical advice adapted to each customer\'s budget and situation in Oloibiri and Ibiade, Nigeria.',
        assessmentScores,
        branding,
        theme: 'indigo',
        idPrefix: 'CRT',
        filenameSuffix: 'ComputerRepairTechnician',
      });
    } catch {
      alert('Certificate generation failed. Please try again.');
    } finally {
      setIsGenCert(false);
    }
  };

  // ── Voice bar ────────────────────────────────────────────────────────────────

  const VoiceBar = ({ text }: { text: string }) => (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-card border border-hair">
      <button onClick={() => isSpeaking ? stopSpeaking() : speak(text)}
        className={`p-2 rounded-lg flex-shrink-0 transition-colors ${isSpeaking ? 'bg-accent text-white' : 'bg-paper text-muted hover:bg-surface'}`}>
        {isSpeaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
      </button>
      <p className="text-xs text-body leading-relaxed">{text}</p>
    </div>
  );

  // ─── Active session UI ────────────────────────────────────────────────────────

  if (activePersona) {
    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col max-w-3xl mx-auto w-full px-4 py-4">
          <div className="flex items-center gap-3 p-4 bg-card border border-hair rounded-2xl mb-3">
            <div className={`w-12 h-12 rounded-xl bg-linear-to-br ${activePersona.colour} flex items-center justify-center text-2xl flex-shrink-0`}>
              {activePersona.emoji}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ink">{activePersona.name}, {activePersona.age}</p>
              <p className="text-xs text-muted">{activePersona.occupation}</p>
              <p className="text-xs text-muted mt-0.5">
                {userTurnCount} turn{userTurnCount !== 1 ? 's' : ''} · {userTurnCount >= 3 ? '✅ Ready to save' : `${3 - userTurnCount} more turns to save`}
              </p>
            </div>
            <div className="flex gap-2">
              <div className="flex rounded-xl overflow-hidden border border-hair">
                {(['pidgin', 'english'] as const).map(m => (
                  <button key={m} onClick={() => setVoiceMode(m)}
                    className={`px-2 py-2 text-xs font-bold border-r border-hair last:border-0 transition-all ${voiceMode===m?'bg-accent text-white':'bg-paper text-muted'}`}>
                    {m==='english'?'🇬🇧':'🇳🇬'}
                  </button>
                ))}
              </div>
              <button onClick={saveSession} disabled={userTurnCount < 3}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-colors ${userTurnCount >= 3 ? `bg-accent text-white` : 'bg-hair text-muted cursor-not-allowed'}`}>
                <CheckCircle size={13} /> Save Session
              </button>
              <button onClick={() => { stopSpeaking(); setActivePersona(null); setSessionMessages([]); }}
                className="p-2 text-muted hover:text-ink bg-paper border border-hair rounded-xl transition-colors">
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="px-4 py-2.5 bg-surface border border-hair rounded-xl mb-3 flex items-center gap-2">
            <ShieldCheck size={14} className="text-accent flex-shrink-0" />
            <p className="text-xs text-body">
              You are the technician. Rule out the cheapest, simplest causes first. Address battery, water, and data-safety risks firmly and honestly.
            </p>
          </div>


          <div className="flex-1 bg-card border border-hair rounded-2xl flex flex-col overflow-hidden" style={{ height: '420px' }}>
            <div className="flex-1 overflow-y-auto p-4 stack-y-3">
              {sessionMessages.map(msg => (
                <div key={msg.id} className={`flex items-start gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'assistant' && (
                    <div className={`w-8 h-8 rounded-lg bg-linear-to-br ${activePersona.colour} flex items-center justify-center text-base flex-shrink-0`}>
                      {activePersona.emoji}
                    </div>
                  )}
                  <div className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${msg.role === 'user' ? 'bg-card border border-hair text-body rounded-tr-sm' : 'bg-paper text-body rounded-tl-sm'}`}>
                    <p className="text-[10px] font-bold mb-1 opacity-60">{msg.role === 'user' ? 'You (Technician)' : activePersona.name}</p>
                    {msg.content}
                    {msg.role === 'assistant' && <AIPidginCoachWrapper englishText={msg.content} />}
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center flex-shrink-0">
                      <Wrench size={14} className="text-white" />
                    </div>
                  )}
                </div>
              ))}
              {isSending && (
                <div className="flex items-start gap-2">
                  <div className={`w-8 h-8 rounded-lg bg-linear-to-br ${activePersona.colour} flex items-center justify-center text-base flex-shrink-0`}>{activePersona.emoji}</div>
                  <div className="bg-paper rounded-2xl rounded-tl-sm px-4 py-3">
                    <div className="flex gap-1.5">{[0,150,300].map(d=><div key={d} className="w-1.5 h-1.5 rounded-full bg-muted animate-bounce" style={{animationDelay:`${d}ms`}}/>)}</div>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
            <div className="border-t border-hair p-3">
              <div className="flex items-end gap-2">
                <textarea ref={inputRef} value={inputText} onChange={e => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown} rows={2} placeholder={`Advise ${activePersona.name}…`}
                  disabled={isSending}
                  className="flex-1 bg-paper border border-hair rounded-xl px-3 py-2.5 text-sm text-ink placeholder-muted outline-hidden focus:border-accent resize-none leading-relaxed disabled:opacity-50"
                />
                <div className="flex flex-col gap-1.5">
                  <button onClick={toggleListening}
                    className={`p-2.5 rounded-xl transition-colors ${isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-paper text-muted hover:bg-surface'}`}>
                    {isListening ? <MicOff size={15} /> : <Mic size={15} />}
                  </button>
                  <button onClick={sendMessage} disabled={!inputText.trim() || isSending}
                    className={`p-2.5 rounded-xl transition-colors ${inputText.trim() && !isSending ? `bg-accent text-white` : 'bg-hair text-muted cursor-not-allowed'}`}>
                    <Send size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── Overview ─────────────────────────────────────────────────────────────────

  if (view === 'overview') {
    const wFilled = writtenFilled(portfolio);
    const sCount  = portfolio.sessions.length;
    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <Navbar />
        <main className="flex-1 overflow-y-auto relative z-10">
          <div className="max-w-2xl mx-auto px-6 py-8 stack-y-5">
            <VoiceBar text="Welcome to the Computer Repair Technician Certification. Complete three written sections and at least two live consultations with different customers, then submit for evaluation." />

            <div className="p-6 bg-surface border border-hair rounded-2xl text-center stack-y-2">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-accent hover:bg-accent/90 flex items-center justify-center">
                <Wrench size={32} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-ink">Computer Repair Technician Certification</h1>
              <p className="text-sm text-muted">Community Impact Track · {branding.institutionName}</p>
              <div className="flex justify-center">
                <PidginTooltip
                  originalText={`Community Impact Track · ${branding.institutionName}`}
                  hintText="Tap here to translate this page subtitle into Nigerian Pidgin."
                />
              </div>
              <p className="text-sm text-body leading-relaxed max-w-md mx-auto">
                Prove you can diagnose and advise on common device problems for real customers — with accurate repair knowledge, firm safety guidance, and practical advice for each customer's budget and situation.
              </p>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-4">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">What you need to complete</h2>
              <div className="stack-y-3">
                {[
                  { icon: <PenLine size={16} />, colour: 'text-accent', title: 'Written Portfolio (3 sections)',
                    desc: 'Your technician approach, a safety-critical diagnosis response, and a specific repair plan.',
                    done: wFilled === 3, progress: `${wFilled}/3 completed` },
                  { icon: <MessageSquare size={16} />, colour: 'text-blue-400', title: `Consultation Sessions (minimum ${MIN_SESSIONS})`,
                    desc: 'Live role-plays — the AI plays a local customer, you are the technician. At least 3 turns each, with different people.',
                    done: sCount >= MIN_SESSIONS, progress: `${sCount}/${MIN_SESSIONS} completed` },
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
                    <Wrench size={12} className="text-accent flex-shrink-0 mt-0.5" />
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
    const sCount  = portfolio.sessions.length;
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
                <span className={sCount >= MIN_SESSIONS ? 'text-accent font-semibold' : ''}>Sessions {sCount}/{MIN_SESSIONS}</span>
                {ready && <CheckCircle size={13} className="text-accent" />}
              </div>
            </div>

            <div className="flex gap-1 p-1 bg-paper rounded-xl">
              {(['written', 'sessions'] as BuildTab[]).map(tab => (
                <button key={tab} onClick={() => setBuildTab(tab)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${buildTab === tab ? 'bg-accent text-white' : 'text-muted hover:text-body'}`}>
                  {tab === 'written' ? `Written Portfolio (${wFilled}/3)` : `Consultations (${sCount}/${MIN_SESSIONS})`}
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
                <button onClick={() => setBuildTab('sessions')}
                  className="w-full py-3 flex items-center justify-center gap-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                  Next: Consultation Sessions <ArrowRight size={14} />
                </button>
              </div>
            )}

            {buildTab === 'sessions' && (
              <div className="stack-y-4">
                {portfolio.sessions.length > 0 && (
                  <div className="stack-y-2">
                    <p className="text-xs font-semibold text-muted uppercase tracking-wider">Completed Consultations</p>
                    {portfolio.sessions.map(s => (
                      <div key={s.personaId} className="flex items-center gap-3 p-3 bg-surface border border-hair rounded-xl">
                        <span className="text-2xl">{s.personaEmoji}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-ink">{s.personaName}</p>
                          <p className="text-xs text-muted">{s.turnCount} turns · saved</p>
                        </div>
                        <CheckCircle size={16} className="text-accent" />
                        <button onClick={() => removeSession(s.personaId)} className="p-1 text-muted hover:text-red-400 transition-colors"><X size={13} /></button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="stack-y-2">
                  <p className="text-xs font-semibold text-muted uppercase tracking-wider">
                    {portfolio.sessions.length < MIN_SESSIONS
                      ? `Choose a customer to advise (need ${MIN_SESSIONS - portfolio.sessions.length} more)`
                      : 'Add more consultations (optional)'}
                  </p>
                  {CUSTOMER_PERSONAS.map(persona => {
                    const done = portfolio.sessions.some(s => s.personaId === persona.id);
                    return (
                      <button key={persona.id} onClick={() => startSession(persona)}
                        className={`w-full text-left flex items-start gap-3 p-4 rounded-xl border transition-all ${done ? 'border-hair bg-surface opacity-75' : 'border-hair bg-paper hover:border-hair hover:bg-paper'}`}>
                        <div className={`w-12 h-12 rounded-xl bg-linear-to-br ${persona.colour} flex items-center justify-center text-2xl flex-shrink-0`}>
                          {persona.emoji}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-ink">{persona.name}, {persona.age}</p>
                            {done && <CheckCircle size={13} className="text-accent" />}
                          </div>
                          <p className="text-xs text-muted">{persona.mainChallenge}</p>
                          <p className="text-xs text-muted mt-1 italic">"{persona.openingLine.slice(0, 85)}…"</p>
                        </div>
                        <ChevronRight size={16} className="text-muted flex-shrink-0 mt-2" />
                      </button>
                    );
                  })}
                </div>

                {ready && (
                  <div className="stack-y-3 pt-2">
                    <div className="p-3 bg-surface border border-hair rounded-xl flex items-center gap-2">
                      <CheckCircle size={15} className="text-accent" />
                      <p className="text-sm text-muted font-semibold">Portfolio complete! Ready to evaluate.</p>
                    </div>
                    <button onClick={handleEvaluate} disabled={isEvaluating}
                      className="w-full flex items-center justify-center gap-2 py-3.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white font-bold rounded-xl transition-all">
                      {isEvaluating ? <><Loader2 size={16} className="animate-spin" /> Evaluating portfolio…</> : <><Star size={16} /> Submit for Evaluation</>}
                    </button>
                  </div>
                )}

                {evalError && (
                  <div className="p-4 bg-red-500/15 border border-hair rounded-xl text-red-300 flex gap-2 text-sm">
                    <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />{evalError}
                  </div>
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
          <div className="max-w-2xl mx-auto px-6 py-6 stack-y-5">
            <VoiceBar text={`Your Computer Repair Technician Certification results are ready. ${allProficient ? 'Congratulations — you have achieved certification level on all criteria!' : 'Continue building your portfolio and try again.'}`} />

            {overallScore !== null && (
              <div className={`p-5 rounded-2xl border ${allProficient ? 'bg-green-50 border-green-300' : 'bg-card border border-hair'} flex items-center gap-5`}>
                <ScoreRing score={Math.round(overallScore)} />
                <div className="flex-1 min-w-0">
                  <p className="text-lg font-bold text-ink">{overallScore.toFixed(1)} / 3.0 overall</p>
                  <p className={`text-sm font-semibold ${allProficient ? 'text-accent' : 'text-amber-400'}`}>
                    {allProficient ? '🎓 Certification level achieved on all criteria!' : 'Proficient (2/3) required on all criteria.'}
                  </p>
                </div>
                {allProficient && (
                  <button onClick={() => setView('certificate')}
                    className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors flex-shrink-0">
                    <Trophy size={15} /> Get Certificate
                  </button>
                )}
              </div>
            )}

            {assessmentScores.length > 0 && (
              <div className="stack-y-2">
                {assessmentScores.map(sc => {
                  const dim = RUBRIC_DIMENSIONS.find(d => d.label === sc.assessment_name);
                  const { text, color, bg, border } = scoreLabel(sc.score);
                  return (
                    <div key={sc.assessment_name} className={`rounded-xl border ${border} ${bg} p-4`}>
                      <div className="flex items-center gap-3 mb-2">
                        <ScoreRing score={sc.score} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-ink">{sc.assessment_name}</p>
                          <p className={`text-xs font-semibold ${color}`}>{text}</p>
                        </div>
                      </div>
                      {sc.evidence && <p className="text-xs text-body leading-relaxed pl-14">{sc.evidence}</p>}
                      {dim && sc.score !== null && sc.score < 2 && (
                        <div className="mt-2 pl-14 text-[10px] text-blue-300 leading-relaxed">
                          <span className="text-muted">To reach Proficient: </span>{dim.desc}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {evalError && (
              <div className="p-4 bg-red-500/15 border border-hair rounded-xl text-red-300 flex gap-2 text-sm">
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />{evalError}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button onClick={() => setView('build')}
                className="flex items-center gap-2 px-5 py-2.5 bg-accent hover:bg-accent/90 text-white text-sm font-bold rounded-xl transition-colors">
                <PenLine size={14} /> Continue Building
              </button>
              <button onClick={handleEvaluate} disabled={isEvaluating}
                className="flex items-center gap-2 px-5 py-2.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white text-sm font-bold rounded-xl transition-colors">
                {isEvaluating ? <><Loader2 size={14} className="animate-spin" /> Evaluating…</> : <><RefreshCw size={14} /> Re-evaluate</>}
              </button>
              {allProficient && (
                <button onClick={() => setView('certificate')}
                  className="flex items-center gap-2 px-5 py-2.5 bg-accent hover:bg-accent/90 hover:opacity-90 text-white text-sm font-bold rounded-xl transition-colors">
                  <Trophy size={14} /> Get Certificate
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ─── Certificate ──────────────────────────────────────────────────────────────

  if (view === 'certificate') {
    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <Navbar />
        <main className="flex-1 overflow-y-auto relative z-10">
          <div className="max-w-2xl mx-auto px-6 py-6 stack-y-5">
            <VoiceBar text="Enter your name to generate your Computer Repair Technician Certificate." />

            {!allProficient && (
              <div className="p-4 bg-amber-500/15 border border-hair rounded-xl text-amber-300 flex gap-2 text-sm">
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                You need Proficient (2/3) or above on all five criteria to earn your certificate. Continue building and re-evaluate.
              </div>
            )}

            {allProficient && (
              <>
                <div className="p-6 bg-surface border border-hair rounded-2xl text-center stack-y-4">
                  <Trophy size={48} className="text-accent mx-auto" />
                  <div>
                    <h2 className="text-xl font-bold text-ink">🎓 Certification Achieved!</h2>
                    <p className="text-sm text-body mt-1 max-w-sm mx-auto">
                      You have demonstrated the ability to diagnose and advise on common device problems for real customers in rural Nigeria. Enter your name to download your certificate.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {assessmentScores.map(sc => {
                      const { text, color } = scoreLabel(sc.score);
                      return (
                        <div key={sc.assessment_name} className="flex items-center justify-between px-3 py-1.5 bg-paper rounded-lg">
                          <span className="text-body truncate text-left">{sc.assessment_name}</span>
                          <span className={`font-bold flex-shrink-0 ml-2 ${color}`}>{text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="stack-y-3">
                  <label className="block text-sm font-semibold text-body">Full name as it should appear on the certificate:</label>
                  <input type="text" value={certName} onChange={e => setCertName(e.target.value)}
                    placeholder="e.g. Amara Johnson"
                    className="w-full bg-paper border border-hair rounded-xl px-4 py-3 text-ink placeholder-muted outline-hidden focus:border-accent text-base"
                  />
                  <button onClick={generateCertificate} disabled={!certName.trim() || isGenCert}
                    className="w-full flex items-center justify-center gap-3 py-3.5 bg-accent hover:bg-accent/90 disabled:opacity-50 text-white font-bold rounded-xl transition-all">
                    {isGenCert ? <><Loader2 size={18} className="animate-spin" /> Generating PDF…</> : <><Download size={18} /> Download Certificate</>}
                  </button>
                  <p className="text-center text-xs text-muted">{`Indigo-themed PDF · ${branding.institutionName}`}</p>
                </div>
              </>
            )}

            <button onClick={() => setView('overview')} className="w-full py-2 text-xs text-muted hover:text-body transition-colors">← Back to Overview</button>
          </div>
        </main>
      </div>
    );
  }

  return null;
};

export default ComputerRepairTechnicianCertificationPage;
