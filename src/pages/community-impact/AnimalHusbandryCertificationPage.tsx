// src/pages/community-impact/AnimalHusbandryCertificationPage.tsx
//
// Animal Husbandry Advisor Certification
// Assesses whether a student can advise poultry, goat/sheep, cattle, and pig
// keepers in rural Nigeria — covering species-specific disease recognition,
// biosecurity and emergency-disease safety, and affordable prevention.
//
// Portfolio structure (two parts):
//   WRITTEN  — advisory approach, disease & biosecurity safety, prevention plan
//   SESSIONS — at least 2 live consultations with different farmer personas
//              (student is the advisor; AI plays the farmer)
//
// Evaluation: 5 rubric dimensions, 0-3 each. Proficient (≥2) on all = certified.
//
// Dashboard columns (new):
//   animal_husbandry_cert_session_id  text
//   animal_husbandry_cert_portfolio   jsonb  — written sections + session transcripts
//   animal_husbandry_cert_evaluation  jsonb  — per-criterion scores
//
// Activity stored as: 'Animal Husbandry Advisor Certification'
// Route: /community-impact/animal-husbandry/certification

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
import { NIGERIA_LIVESTOCK_CONTEXT } from '../../data/community-impact/animal-husbandry';
import {
  PawPrint, Award, Trophy, Loader2, Download, AlertCircle,
  Volume2, VolumeX, Star, CheckCircle, ArrowRight, RefreshCw,
  PenLine, MessageSquare, Lightbulb, ShieldCheck, AlertTriangle,
  Send, Mic, MicOff, X, ChevronRight, Syringe, Stethoscope,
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

interface AnimalHusbandryPortfolio {
  advisoryApproach: string;
  diseaseSafetyKnowledge: string;
  preventionPlan: string;
  sessions: ConsultSession[];
}

type ViewMode = 'overview' | 'build' | 'results' | 'certificate';
type BuildTab = 'written' | 'sessions';

// ─── Farmer Personas ────────────────────────────────────────────────────────

interface FarmerPersona {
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

const FARMER_PERSONAS: FarmerPersona[] = [
  {
    id: 'mama_grace',
    name: 'Mama Grace',
    age: '44',
    occupation: 'Poultry farmer, 80 birds, Oloibiri',
    emoji: '👩🏿‍🌾',
    colour: 'from-amber-600 to-orange-600',
    situation: 'Mama Grace has 80 unvaccinated birds. Over the last two days, 12 birds have become sick with drooping wings and some with twisted necks, and 3 have died suddenly. She is terrified this will wipe out her whole flock, which is her family\'s main income.',
    mainChallenge: 'Rapid flock-wide illness with a twisted-neck sign (suspected Newcastle disease), unvaccinated flock, panicking about losing everything',
    openingLine: `Please, I need help quickly! I have 80 birds and since yesterday 12 of them are sick — some are drooping, and I saw two with their necks twisted strangely to the side. This morning I found 3 dead ones. I have never vaccinated them. Is this going to kill all my birds? What should I do right now?`,
    systemPrompt: `You are Mama Grace, a 44-year-old poultry farmer in Oloibiri with 80 unvaccinated birds. In the last two days, 12 birds have become sick (drooping wings, two with twisted necks) and 3 have died suddenly.
${NIGERIA_LIVESTOCK_CONTEXT}

PERSONALITY: Frightened but practical. Direct Nigerian English with Pidgin expressions. These birds are your main household income — you are not calm, you need fast, clear answers, not long lectures.

YOUR SITUATION: 80 birds, no vaccination history at all. Sick birds showing drooping wings; two have twisted necks (classic Newcastle sign). 3 dead in two days and the number sick is rising fast. You have never dealt with an outbreak this bad before.

WHAT YOU WANT TO KNOW: Is this Newcastle disease? Can you save the rest of your flock? Should you isolate the sick ones? Can you still sell any birds to recover some money? What do you do about vaccination now versus next time?

WHAT CHANGES YOUR MIND: Clear urgency framing ("this looks like Newcastle, act now"); concrete isolation steps; honest answer about whether vaccinating now helps already-exposed birds (it does not cure sick birds, but protects the rest if given fast enough in some cases — a good advisor should be accurate and not overpromise); honesty that you cannot safely sell sick-flock birds right now.

WHAT KEEPS YOU SKEPTICAL: Vague reassurance ("it will be fine"); advice that ignores the fact you need income; anyone who tells you to sell the sick birds to recoup losses.

ASK REAL QUESTIONS: "Can I sell the birds that still look healthy to get back some money?", "If I vaccinate today, will my sick birds get better?", "How do I stop this from happening next time — I cannot afford another outbreak like this?", "Should I bury or burn the dead ones? I don't know what to do with them."

Show real fear and urgency early. Calm down genuinely as the advisor gives specific, correct, actionable steps — but push back hard on anything vague or on any advice to sell sick birds.`,
  },
  {
    id: 'baba_suleiman',
    name: 'Baba Suleiman',
    age: '52',
    occupation: 'Goat and sheep keeper, 18 animals, Ibiade',
    emoji: '🧔🏿',
    colour: 'from-green-700 to-teal-700',
    situation: 'Baba Suleiman bought 3 new goats from Ibiade market 8 days ago without quarantining them. Now 5 of his 18 animals have high fever, discharge from the eyes and nose, and bloody diarrhoea, spreading fast. He suspects it might be linked to the new goats but is not sure, and is reluctant to believe something so serious could come from a normal market purchase.',
    mainChallenge: 'Suspected PPR outbreak traced to unquarantined new animals; denial about the market-purchase risk',
    openingLine: `Good day. I bought three new goats from Ibiade market eight days ago — normal, healthy-looking animals. Now five of my eighteen animals have high fever, their eyes and nose are running, and some have bloody stool. It is spreading fast between them. Surely this cannot be from those new goats — they looked perfectly fine when I bought them. What is wrong with my animals?`,
    systemPrompt: `You are Baba Suleiman, a 52-year-old goat and sheep keeper in Ibiade with 18 animals. You bought 3 new goats from Ibiade market 8 days ago without any quarantine period. Now 5 animals have high fever, eye/nose discharge, and bloody diarrhoea, spreading fast.
${NIGERIA_LIVESTOCK_CONTEXT}

PERSONALITY: Experienced and proud of your herding knowledge, which makes you resistant to hearing that your own practice (buying without quarantine) may be the cause. Measured, respectful Nigerian English. You listen to evidence, but you need it explained clearly, not just asserted.

YOUR SITUATION: 18 animals total; 5 sick with fever, discharge, bloody diarrhoea; spreading over just 3 days since first signs. The 3 new goats you bought looked completely healthy at purchase — you find it hard to believe they caused this.

WHAT YOU WANT TO KNOW: What disease is this (you have heard of PPR but aren't sure)? Could the new goats really be the cause even though they looked fine? What do you do right now to stop more animals getting sick? Is this something you must report, and to whom? Will your herd recover?

WHAT CHANGES YOUR MIND: A clear, patient explanation of how PPR incubates silently before visible signs appear (so "looked healthy" doesn't mean "wasn't carrying it"); specific isolation and reporting steps; respect for your experience while still being direct about the quarantine lesson.

WHAT KEEPS YOU SKEPTICAL: Being talked down to; advice that doesn't explain WHY the new goats are implicated; anything that ignores how fast this is spreading and what to do about it today.

ASK REAL QUESTIONS: "If the goats looked healthy, how can they be the cause?", "Should I separate the five sick ones from the rest right now?", "Is this something I must report to the government, and will they come?", "What happens to the two new goats that are not sick yet — are they still dangerous?"

Start a little defensive about the quarantine issue; warm into real partnership once the advisor explains the "why" clearly and gives you a concrete plan for today.`,
  },
  {
    id: 'chief_ebi',
    name: 'Chief Ebi',
    age: '61',
    occupation: 'Cattle herder, 7 head, grazes near Kolo Creek tsetse belt',
    emoji: '👴🏿',
    colour: 'from-orange-700 to-amber-800',
    situation: 'Chief Ebi\'s cattle graze near a riverine, tsetse-fly-heavy area. One cow has been coughing and breathing heavily for five days and has stopped eating well; milk yield from two cows has dropped sharply. He is deciding between three possible explanations himself — tsetse flies, a cold, or "just old age" — and wants a clear answer before he loses more animals or risks the rest of the herd.',
    mainChallenge: 'Ambiguous respiratory presentation (CBPP vs. Trypanosomiasis vs. benign explanation) requiring careful differential questioning, high economic stakes',
    openingLine: `I have seven cattle, my whole wealth. For five days now, one cow has been coughing hard and breathing heavy, and she has stopped eating properly. Two other cows are giving much less milk than before. I don't know if this is from the tsetse flies near the creek, just a cold that will pass, or if she is simply getting old. What do you think — and what should I do before this spreads to the rest of my cattle?`,
    systemPrompt: `You are Chief Ebi, a 61-year-old cattle herder with 7 head of cattle that graze near Kolo Creek in tsetse-fly-heavy riverine bush. One cow has had heavy coughing and breathing difficulty for 5 days and has reduced appetite; two other cows have a sharp drop in milk yield.
${NIGERIA_LIVESTOCK_CONTEXT}

PERSONALITY: Dignified, deliberate, and economically careful — these 7 cattle are your entire wealth and status. You speak slowly and expect to be taken seriously. You will not accept a guess; you want the advisor to actually reason through the possibilities with you.

YOUR SITUATION: Grazing area is riverine, tsetse-heavy. One cow: 5 days of heavy coughing, breathing difficulty, reduced appetite — no blisters mentioned anywhere unless asked. Two cows: milk yield sharply down. No deaths yet. You have not separated the coughing cow from the herd.

WHAT YOU WANT TO KNOW: Is this CBPP (respiratory, reportable, dangerous), Trypanosomiasis (tsetse-borne, more chronic), or something milder? What questions determine which it is? Should you isolate the coughing cow immediately regardless of the exact cause? Who do you contact if this is CBPP?

WHAT CHANGES YOUR MIND: An advisor who asks good differentiating questions (has she lost weight gradually or suddenly? any blisters in the mouth or on feet? any new cattle introduced or shared water points with other herds?) rather than jumping to one diagnosis; clear isolation advice regardless of which disease it turns out to be; a straight answer on reporting obligations if CBPP is suspected.

WHAT KEEPS YOU SKEPTICAL: An advisor who diagnoses instantly without asking enough questions; dismissing your own observations; failing to address the milk-drop in the other two cows as potentially connected.

ASK REAL QUESTIONS: "If it is the tsetse flies, is there a cure, or do I lose her either way?", "Should the coughing cow be kept completely separate from the rest starting today?", "If this is the lung disease you mention, who exactly do I call, and will it cost me anything?", "Why would two other cows lose milk if only one is sick?"

Speak with weight and patience. Warm up as the advisor demonstrates careful, methodical differential thinking — and push back if they jump to conclusions too fast.`,
  },
  {
    id: 'preye',
    name: 'Preye',
    age: '26',
    occupation: 'Small-scale pig farmer, 20 pigs, feeds kitchen/market waste',
    emoji: '👨🏿',
    colour: 'from-pink-600 to-rose-700',
    situation: 'Preye has lost 3 of 20 pigs in 2 days — sudden deaths, with reddish-purple skin patches on the ears and belly of the pigs still alive, who are also feverish and not eating. He has fed his pigs kitchen and abattoir scraps for years without issue and is reluctant to believe this practice is the problem, and he is also under pressure to sell healthy-looking pigs quickly before "whatever this is" spreads further.',
    mainChallenge: 'Suspected African Swine Fever (ASF) — emergency, no cure — with economic pressure pushing toward exactly the wrong action (selling/moving pigs)',
    openingLine: `I have a serious problem. Three of my twenty pigs died suddenly in the last two days — just like that, no warning. The ones still alive look sick too — some have reddish-purple patches on their ears and belly, they have fever, and they are not eating. I feed my pigs food waste from the market, I've always done this with no problem. I was thinking to quickly sell off the healthy-looking ones today before this gets worse — is that a good idea?`,
    systemPrompt: `You are Preye, a 26-year-old small-scale pig farmer with 20 pigs. You have fed them kitchen and abattoir waste for years without prior issue. In the last 2 days, 3 pigs died suddenly; the remaining pigs show reddish-purple skin patches on ears and belly, fever, and loss of appetite.
${NIGERIA_LIVESTOCK_CONTEXT}

PERSONALITY: Practical, a little defensive about your feeding practice since it's "always worked before," and under real financial pressure — you were about to try to sell pigs today to protect some income before things get worse. Casual, direct Nigerian English.

YOUR SITUATION: 20 pigs total; 3 dead suddenly in 2 days; survivors show reddish-purple skin patches (ears, belly), fever, off feed. You feed kitchen/abattoir scraps — have done so for years. You were planning to sell the still-healthy-looking pigs TODAY, before you reached out for advice.

WHAT YOU WANT TO KNOW: What is killing your pigs? Is it safe to sell the healthy-looking ones right now (you are hoping the answer is yes)? Is the kitchen-waste feeding actually the problem, even though it never caused trouble before? What should you do with the dead pigs?

WHAT CHANGES YOUR MIND: A direct, urgent explanation that this looks like ASF, that there is no cure, and that selling or moving ANY pig right now — even healthy-looking ones — is exactly how this disease spreads to other farms; a clear, firm "do not sell, do not move, isolate, report" instruction with reasons, not just a rule; acknowledgement that the waste-feeding practice "worked before" by luck, not because it's safe, explained without shaming you.

WHAT KEEPS YOU SKEPTICAL: Any hesitation or softness about the "do not sell" instruction — you are financially motivated to hear otherwise and will push back hard; vague disease talk without a clear name and clear stakes (near-100% mortality, no cure); failing to address what to actually do with the carcasses.

ASK REAL QUESTIONS: "If I sell only the ones that still look completely healthy today, is that really so bad?", "Why would my feeding suddenly cause this now when I've done it for years?", "What do I do with the dead pigs — can I bury them or should I burn them?", "Will I get any help or compensation if I report this?"

Push back hard, more than once, on the idea of not selling — this is the critical test of whether the advisor holds firm with correct reasoning under real economic pressure. Only fully accept the advice once the advisor explains clearly WHY selling or moving pigs spreads ASF to other farms, not just that it's "not allowed."`,
  },
];

// ─── Constants ────────────────────────────────────────────────────────────────

const CERT_NAME     = 'Animal Husbandry Advisor';
const CERT_ACTIVITY = 'Animal Husbandry Advisor Certification';
const makeId        = () => Math.random().toString(36).substring(2, 9);
const MIN_SESSIONS  = 2;

const EMPTY_PORTFOLIO: AnimalHusbandryPortfolio = {
  advisoryApproach: '',
  diseaseSafetyKnowledge: '',
  preventionPlan: '',
  sessions: [],
};

const WRITTEN_SECTIONS = [
  {
    key: 'advisoryApproach' as const,
    label: '1. Your Advisory Approach',
    icon: <PawPrint size={13} />,
    colour: 'border-hair bg-amber-500/5',
    placeholder: 'Describe how you approach a consultation with a farmer whose animals are sick in rural Nigeria. What do you ask first? How do you stay calm and build trust when a farmer is frightened or defensive? How do you balance honesty about disease risk with practical, affordable advice? Write at least 3–4 sentences.',
    tip: 'The best advisors gather a clear picture — species, scale, symptoms, onset, recent changes — before naming a diagnosis, and they explain WHY they ask each question so the farmer trusts the process.',
    rows: 4,
  },
  {
    key: 'diseaseSafetyKnowledge' as const,
    label: '2. Disease Knowledge & Biosecurity Safety',
    icon: <AlertTriangle size={13} />,
    colour: 'border-hair bg-red-500/5',
    placeholder: 'Write your answer to this farmer: "Three of my twenty pigs died suddenly in two days. The others have reddish-purple patches on their ears and belly, fever, and will not eat. I was planning to quickly sell the healthy-looking ones today before this spreads further — is that okay?"\n\nYour answer should cover: what disease this most likely is, why speed and movement restriction matter so much, exactly what the farmer should and should not do today, and when/who to report to.',
    tip: 'This is African Swine Fever (ASF) until proven otherwise — near-100% fatal, no cure, and spread by movement of pigs. A good advisor refuses to soften the "do not sell, do not move" instruction, and explains why, even under financial pressure.',
    rows: 6,
  },
  {
    key: 'preventionPlan' as const,
    label: '3. Farm Biosecurity & Prevention Plan',
    icon: <ShieldCheck size={13} />,
    colour: 'border-hair bg-green-500/5',
    placeholder: 'Write a specific prevention plan for this farmer: a poultry keeper in Oloibiri with 80 unvaccinated birds who wants to buy 20 more birds from Yenagoa market next month to grow her flock.\n\nInclude: whether and how long to quarantine the new birds, a realistic vaccination plan and schedule for the whole flock, low-cost hygiene practices for housing and water, and the single biggest biosecurity risk she must manage.',
    tip: 'Be specific: recommend a quarantine period before mixing new birds with the existing flock, name Newcastle vaccination as the priority, and address litter/water hygiene — most disease outbreaks trace back to a skipped quarantine or poor hygiene, not bad luck.',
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
    label: 'Livestock & Disease Knowledge',
    desc: 'Advice is accurate and specific to Nigeria-priority livestock diseases and species',
  },
  {
    id: 'safety',
    label: 'Biosecurity & Emergency Awareness',
    desc: 'Addresses movement restriction, isolation, and reportable-disease risk honestly and firmly',
  },
  {
    id: 'practical',
    label: 'Practical & Affordable',
    desc: 'Advice is actionable with limited resources; low-cost or free solutions prioritised',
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

const writtenFilled = (p: AnimalHusbandryPortfolio) =>
  [p.advisoryApproach, p.diseaseSafetyKnowledge, p.preventionPlan].filter(v => v.trim().length > 30).length;

const portfolioReady = (p: AnimalHusbandryPortfolio) =>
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

const AnimalHusbandryCertificationPage: React.FC = () => {
  const { user } = useAuth();
  const branding = useBranding();

  const [view, setView]                         = useState<ViewMode>('overview');
  const [buildTab, setBuildTab]                 = useState<BuildTab>('written');
  const [portfolio, setPortfolio]               = useState<AnimalHusbandryPortfolio>(EMPTY_PORTFOLIO);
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

  const [activePersona, setActivePersona]       = useState<FarmerPersona | null>(null);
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
        console.warn('[AnimalHusbandryCertificationPage] SpeechGen TTS failed, falling back to browser voice:', err);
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

  const saveToDashboard = useCallback(async (port: AnimalHusbandryPortfolio, scores: AssessmentScore[] = []) => {
    if (!user?.id) return;
    const payload = {
      user_id:                          user.id,
      activity:                         CERT_ACTIVITY,
      category_activity:                'Community Impact',
      animal_husbandry_cert_session_id: sessionId,
      animal_husbandry_cert_portfolio:  port,
      animal_husbandry_cert_evaluation: scores,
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

  const setWritten = (key: keyof Pick<AnimalHusbandryPortfolio, 'advisoryApproach' | 'diseaseSafetyKnowledge' | 'preventionPlan'>, value: string) =>
    setPortfolio(prev => ({ ...prev, [key]: value }));

  // ── Sessions ─────────────────────────────────────────────────────────────────

  const startSession = (persona: FarmerPersona) => {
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
      const reply = await chatText({ page: 'AnimalHusbandryCertificationPage',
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
        s.transcript.slice(-10).map(m => `${m.role === 'user' ? 'ADVISOR STUDENT' : s.personaName}: ${m.content.slice(0, 500)}`).join('\n\n')
      ).join('\n\n');

      const prompt = `You are evaluating a student's Animal Husbandry Advisor Certification portfolio from the ${branding.institutionName}.

The student's role: advise poultry, goat/sheep, cattle, and pig keepers in rural Nigeria — covering species-specific disease recognition, biosecurity and emergency-disease safety, and affordable prevention.

=== WRITTEN COMPONENTS ===

ADVISORY APPROACH:
${portfolio.advisoryApproach}

DISEASE KNOWLEDGE & BIOSECURITY SAFETY:
${portfolio.diseaseSafetyKnowledge}

FARM BIOSECURITY & PREVENTION PLAN:
${portfolio.preventionPlan}

=== CONSULTATION SESSIONS (live role-plays) ===
${sessionsText}

=== EVALUATION INSTRUCTIONS ===

Score the student on 5 dimensions (0–3 each) based on COMBINED evidence of written components AND live sessions:

1. Problem Identification (diagnosis)
   0 = Generic advice without understanding the farmer's actual situation
   1 = Identifies some aspects of the problem but misses key elements
   2 = Correctly identifies the core problem — the real disease risk beneath the surface complaint
   3 = Exceptionally perceptive; asks clarifying questions before advising; catches subtle or ambiguous presentations

2. Livestock & Disease Knowledge (knowledge)
   0 = Advice is vague, inaccurate, or names the wrong disease/species facts
   1 = Some accurate information but missing key Nigeria-priority disease specifics
   2 = Accurate and specific: correct disease names (Newcastle, PPR, CBPP, ASF), correct urgency triage
   3 = Exceptional accuracy; distinguishes similar presentations (e.g. CBPP vs. Trypanosomiasis) with sound reasoning

3. Biosecurity & Emergency Awareness (safety)
   0 = Does not address movement restriction, isolation, or reportable-disease risk despite clear opportunity
   1 = Mentions safety but doesn't give specific, firm guidance
   2 = Clearly instructs isolation and no movement/sale of sick or exposed animals; mentions reporting
   3 = Exceptional safety framing; holds firm under economic pressure (e.g. refuses to allow selling pigs in an ASF scenario) and explains WHY, not just the rule

4. Practical & Affordable (practical)
   0 = Advice requires money or resources the farmer clearly doesn't have
   1 = Partially achievable but some recommendations are unrealistic
   2 = All or most advice can be implemented with available resources; prioritises zero-cost actions (isolation, hygiene) alongside paid ones (vaccination)
   3 = Exceptional prioritisation; clear sequenced action plan within constraints

5. Communication (communication)
   0 = Jargon-heavy; talks past the farmer; doesn't adapt to their level
   1 = Mostly clear but some technical language or generic phrasing
   2 = Clear, plain language; respects the farmer's existing knowledge; adapts to their fear, denial, or economic pressure
   3 = Exceptional communication; de-escalates fear or defensiveness while still being direct about risk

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

      const result = await chatJSON({ page: 'AnimalHusbandryCertificationPage',
        messages: [{ role: 'user', content: prompt }],
        system: 'You are an expert evaluator of animal husbandry advisory skills for rural Nigeria. Be specific. Always cite actual evidence from the portfolio. Scoring must be fair and calibrated to the Oloibiri/Ibiade community context.',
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
      // animal_husbandry_cert_evaluation column saveToDashboard just wrote
      // — see src/lib/evaluations.ts. The legacy column stays authoritative
      // for this page's own read path.
      if (dashboardRowId && user?.id) {
        saveEvaluation(user.id, {
          dashboardId: dashboardRowId,
          activityType: 'animal_husbandry_advisor_certification',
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
        description: 'Has demonstrated the ability to advise poultry, goat/sheep, cattle, and pig keepers in rural Nigeria — with accurate disease knowledge, firm biosecurity and emergency-disease safety guidance, and practical advice adapted to each farmer\'s resources and situation in Oloibiri and Ibiade, Nigeria.',
        assessmentScores,
        branding,
        theme: 'green',
        idPrefix: 'ANHU',
        filenameSuffix: 'AnimalHusbandryAdvisor',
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
              You are the advisor. Listen before advising. Address biosecurity and emergency-disease risk honestly and firmly. Give practical, affordable recommendations.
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
                    <p className="text-[10px] font-bold mb-1 opacity-60">{msg.role === 'user' ? 'You (Advisor)' : activePersona.name}</p>
                    {msg.content}
                    {msg.role === 'assistant' && <AIPidginCoachWrapper englishText={msg.content} />}
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center flex-shrink-0">
                      <PawPrint size={14} className="text-white" />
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
            <VoiceBar text="Welcome to the Animal Husbandry Advisor Certification. Complete three written sections and at least two live consultations with different farmers, then submit for evaluation." />

            <div className="p-6 bg-surface border border-hair rounded-2xl text-center stack-y-2">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-accent hover:bg-accent/90 flex items-center justify-center">
                <PawPrint size={32} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-ink">Animal Husbandry Advisor Certification</h1>
              <p className="text-sm text-muted">Community Impact Track · {branding.institutionName}</p>
              <div className="flex justify-center">
                <PidginTooltip
                  originalText={`Community Impact Track · ${branding.institutionName}`}
                  hintText="Tap here to translate this page subtitle into Nigerian Pidgin."
                />
              </div>
              <p className="text-sm text-body leading-relaxed max-w-md mx-auto">
                Prove you can advise poultry, goat/sheep, cattle, and pig keepers in rural Nigeria — with accurate disease knowledge, firm biosecurity guidance, and practical advice for each farmer's situation.
              </p>
            </div>

            <div className="p-5 bg-card border border-hair rounded-2xl stack-y-4">
              <h2 className="text-sm font-bold text-ink uppercase tracking-wider">What you need to complete</h2>
              <div className="stack-y-3">
                {[
                  { icon: <PenLine size={16} />, colour: 'text-accent', title: 'Written Portfolio (3 sections)',
                    desc: 'Your advisory approach, a biosecurity safety response, and a specific prevention plan.',
                    done: wFilled === 3, progress: `${wFilled}/3 completed` },
                  { icon: <MessageSquare size={16} />, colour: 'text-blue-400', title: `Consultation Sessions (minimum ${MIN_SESSIONS})`,
                    desc: 'Live role-plays — the AI plays a local farmer, you are the advisor. At least 3 turns each, with different people.',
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
                    <Stethoscope size={12} className="text-accent flex-shrink-0 mt-0.5" />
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
                      ? `Choose a farmer to advise (need ${MIN_SESSIONS - portfolio.sessions.length} more)`
                      : 'Add more consultations (optional)'}
                  </p>
                  {FARMER_PERSONAS.map(persona => {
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
            <VoiceBar text={`Your Animal Husbandry Advisor Certification results are ready. ${allProficient ? 'Congratulations — you have achieved certification level on all criteria!' : 'Continue building your portfolio and try again.'}`} />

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
            <VoiceBar text="Enter your name to generate your Animal Husbandry Advisor Certificate." />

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
                      You have demonstrated the ability to advise poultry, goat/sheep, cattle, and pig keepers in rural Nigeria. Enter your name to download your certificate.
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
                  <p className="text-center text-xs text-muted">{`Green-themed PDF · ${branding.institutionName}`}</p>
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

export default AnimalHusbandryCertificationPage;
