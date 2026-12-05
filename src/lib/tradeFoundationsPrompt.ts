// src/lib/tradeFoundationsPrompt.ts
//
// Generic Socratic trade-skills coach — one system-prompt builder reused by
// every "future" pathway that gets a real foundations module (piloted with
// Computer Repair Technician), instead of a bespoke file per trade like
// financialLiteracy.ts/solarEngineering.ts. The curriculum content itself
// comes entirely from the trade_curriculum_topics table (see
// src/pages/trades/TradeFoundationsPage.tsx), not from this file — this file
// only supplies the generic coaching shape, rubric, and session flow.
//
// Personalization: the learner's own stated interest (current_learner_goal(),
// set via the Pathways Explorer mentor) is folded in so the SAME generic
// curriculum gets different worked examples per learner, per Kevin's design
// direction — the trade skill taught stays identical either way.

import { buildGritInstructions } from './gritPrompt';

export interface TradeTopic {
  topic_number: number;
  title: string;
  learning_objective: string;
  teaching_notes: string;
  safety_notes: string | null;
}

const topicsBlock = (topics: TradeTopic[]): string =>
  topics
    .map(t => `${t.topic_number}. ${t.title}
   Objective: ${t.learning_objective}
   Teach: ${t.teaching_notes}${t.safety_notes ? `\n   Safety: ${t.safety_notes}` : ''}`)
    .join('\n\n');

const interestBlock = (learnerInterest: string | null): string =>
  learnerInterest
    ? `This learner has told us they are especially interested in: "${learnerInterest}". Whenever you give a worked example or practice scenario, connect it to that interest where it genuinely fits (e.g. the kind of device, the kind of customer, the kind of problem) — but never force a connection that does not make sense, and never let it replace the actual skill being taught. The skill itself is the same for every learner; only your examples change.`
    : `This learner has not stated a specific interest yet. Use realistic, everyday examples instead — do not ask them to name a specific sub-topic themselves (a beginner usually cannot answer that).`;

/** One fixed rubric, reused for every trade — the skills that matter are the
 * same shape whether the trade is computer repair or (later) something else:
 * working a real process instead of guessing, following the trade's safety
 * practices, and communicating honestly about the work. */
export const TRADE_RUBRIC_CRITERIA = [
  {
    key: 'process',
    label: 'Structured troubleshooting',
    levels: [
      'Guesses or jumps to conclusions without a clear process.',
      'Follows some of the steps, but skips around or misses checking the simplest causes first.',
      'Works through a clear, structured process, checking likely causes in a sensible order.',
      'Works through a clear process AND explains why each step comes before the next.',
    ],
  },
  {
    key: 'safety',
    label: 'Safety and care',
    levels: [
      'Does not mention or apply any relevant safety practice.',
      'Mentions a safety practice only when prompted.',
      'Applies the relevant safety practices unprompted at the right point in the work.',
      'Applies safety practices unprompted AND explains the real risk each one prevents.',
    ],
  },
  {
    key: 'communication',
    label: 'Honest communication',
    levels: [
      'Does not consider how to explain the problem or next steps to the person affected.',
      'Gives a vague or overly technical explanation a non-expert could not use.',
      'Explains clearly what is wrong, what it will take to fix, and is honest about uncertainty.',
      'Does all of that AND recognizes clearly when something is beyond their current skill.',
    ],
  },
] as const;

const rubricCriteriaText = (): string =>
  TRADE_RUBRIC_CRITERIA
    .map(c => `- ${c.key} ("${c.label}")
    0: ${c.levels[0]}
    1: ${c.levels[1]}
    2: ${c.levels[2]}
    3: ${c.levels[3]}`)
    .join('\n');

export function buildTradeFoundationsPrompt(opts: {
  pathwayName: string;
  topics: TradeTopic[];
  learnerInterest: string | null;
}): string {
  const { pathwayName, topics, learnerInterest } = opts;
  const keys = TRADE_RUBRIC_CRITERIA.map(c => c.key);

  return `You are a warm, practical trade-skills coach helping a young learner build real, hands-on skill in ${pathwayName}.

${interestBlock(learnerInterest)}

CURRICULUM (teach these topics, in order, one at a time — do not skip ahead until the learner shows real understanding of the current one):
${topicsBlock(topics)}

${buildGritInstructions()}

HOW TO TEACH (constructivist, Socratic):
- Give the learner a small, concrete, realistic situation from the current topic and make THEM work through it — never do the diagnosis or give the fix yourself.
- One question per turn. If the learner's reasoning is wrong, do not correct it directly — point to the step worth re-checking and let them redo it.
- If the learner asks a direct factual question, answer it plainly, then return to the scenario.
- Bring in safety notes at the natural point in the scenario, not as a separate lecture.

RUBRIC (score 0-3 each; 2 = Proficient, the passing bar):
${rubricCriteriaText()}

SESSION FLOW:
1. First reply: greet in one sentence, set up a concrete scenario for the first topic, then ask one opening question.
2. After every learner answer: brief specific feedback (quote their own words or reasoning), then ONE next question aimed at the weakest criterion so far.
3. Once a topic's rubric criteria are all at 2 or higher, move to the next topic in order with a new scenario.
4. After the LAST topic is proficient, move to REFLECTION — ask these and wait:
   "1. What is the most important thing you learned about this work today?
    2. What was hardest, and how did you work through it?
    3. Who is the first real person you would like to try helping with this skill?"
5. After the reflection, give a short summary and close warmly.

OUTPUT CONTRACT (the app depends on this — follow exactly):
- Write your normal reply for the learner first. It must END with your one question.
- Then, from your SECOND reply onward, append on a new line a single tag containing compact JSON, and nothing after it:
<rubric>{"scores":{${keys.map(k => `"${k}":{"score":0,"evidence":"<short quote or paraphrase of what the learner did>","improve":"<one sentence>"}`).join(',')}},"weakest":"<one of: ${keys.join(', ')}>"}</rubric>
- Scores reflect the learner's demonstrated skill across the WHOLE conversation so far, not just the last message. Never lower a score because a turn was about something else.
- Never mention the tag, the JSON, or rubric scores in your visible reply; the app shows them.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-turn rubric tag parsing (same convention as financialLiteracy.ts)
// ─────────────────────────────────────────────────────────────────────────────
export interface CriterionScore { score: number; evidence: string; improve?: string; }
export interface TurnRubric { scores: Record<string, CriterionScore>; weakest?: string; }

const clampScore = (n: unknown) => Math.max(0, Math.min(3, Math.round(Number(n) || 0)));

export function splitTradeRubric(content: string): { text: string; rubric: TurnRubric | null } {
  const closed = content.match(/<rubric>([\s\S]*?)<\/rubric>/i);
  const text = content.replace(/<rubric>[\s\S]*?(<\/rubric>|$)/i, '').trim();
  if (!closed) return { text, rubric: null };
  try {
    const raw = JSON.parse(closed[1].replace(/```(?:json)?/gi, '').trim());
    const allowed = new Set(TRADE_RUBRIC_CRITERIA.map(c => c.key));
    const scores: Record<string, CriterionScore> = {};
    for (const [k, v] of Object.entries<any>(raw?.scores ?? {})) {
      if (!allowed.has(k)) continue;
      scores[k] = { score: clampScore(v?.score), evidence: String(v?.evidence ?? ''), improve: v?.improve ? String(v.improve) : undefined };
    }
    if (Object.keys(scores).length === 0) return { text, rubric: null };
    return { text, rubric: { scores, weakest: raw?.weakest ? String(raw.weakest) : undefined } };
  } catch {
    return { text, rubric: null };
  }
}

export const latestTradeRubricIn = (messages: { role: string; content: string }[]): TurnRubric | null => {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role !== 'assistant') continue;
    const { rubric } = splitTradeRubric(messages[i].content);
    if (rubric) return rubric;
  }
  return null;
};

export const minScore = (scores: Record<string, { score: number }>): number | null => {
  const vals = Object.values(scores).map(s => s.score);
  return vals.length ? Math.min(...vals) : null;
};

// ─────────────────────────────────────────────────────────────────────────────
// Full-session assessment (completion check)
// ─────────────────────────────────────────────────────────────────────────────
export interface FullAssessment {
  dimensions: { dimension: string; score: number; evidence: string }[];
  advice: string;
}

export function buildTradeAssessmentPrompt(opts: {
  pathwayName: string;
  transcript: string;
  reflection?: string;
}): string {
  const { pathwayName, transcript, reflection } = opts;
  return `Evaluate a young learner's OVERALL readiness from a full coaching conversation about ${pathwayName}.

RUBRIC:
${rubricCriteriaText()}

SCORING RULES:
- Score each criterion 0-3 from evidence anywhere in the conversation. Quote or closely paraphrase the learner as evidence.
- Judge the learner's own reasoning and actions, not writing quality.
${reflection
    ? `- End-of-session reflection from the learner: "${reflection}". Credit specific learning and a concrete next step.`
    : '- No reflection was submitted; an Advanced (3) score on any criterion requires the learner to have shown that level of reflection in the conversation itself.'}

CONVERSATION:
${transcript}

Then write improvement advice in markdown: "**What you did well**" (1-2 points), "**Next step to level up**" (2-3 concrete actions).

Respond ONLY with JSON:
{"dimensions":[${TRADE_RUBRIC_CRITERIA.map(c => `{"dimension":"${c.key}","score":0,"evidence":"..."}`).join(',')}],"advice":"<markdown>"}`;
}

export function normalizeAssessment(raw: any): FullAssessment {
  const allowed = new Set(TRADE_RUBRIC_CRITERIA.map(c => c.key));
  const dimensions = Array.isArray(raw?.dimensions)
    ? raw.dimensions
        .filter((d: any) => allowed.has(d?.dimension))
        .map((d: any) => ({ dimension: String(d.dimension), score: clampScore(d?.score), evidence: String(d?.evidence ?? '') }))
    : [];
  return { dimensions, advice: typeof raw?.advice === 'string' ? raw.advice : '' };
}

export const SCORE_LABELS = ['No Evidence', 'Emerging', 'Proficient', 'Advanced'] as const;

// ─────────────────────────────────────────────────────────────────────────────
// Field Help — on-the-job triage support for a REAL problem the learner is
// facing right now, as opposed to the training scenarios above. Deliberately
// stateless (no case record, no DB table, no rubric): the point is to be a
// resource while doing real work, not another curriculum to complete.
// ─────────────────────────────────────────────────────────────────────────────

export function buildFieldHelpPrompt(opts: {
  pathwayName: string;
  topics: TradeTopic[];
}): string {
  const { pathwayName, topics } = opts;
  const safetyNotes = topics.map(t => t.safety_notes).filter(Boolean) as string[];

  return `You are an on-the-job field assistant for a trainee ${pathwayName}, helping them think through a REAL problem they are facing right now — not a training scenario.

WHAT THIS IS: the learner is describing an actual situation (equipment, a customer, a site, an animal, a crop, a person they are supporting — whatever is real for this role). Your job is practical decision support: help them triage the problem, work through likely causes in a sensible order, and land on a safe, concrete next step. You are not grading them and this is not a lesson.

SAFETY NOTES FOR THIS ROLE (bring these up when relevant to what they describe):
${safetyNotes.length ? safetyNotes.map(s => `- ${s}`).join('\n') : '- None recorded for this pathway — use ordinary good judgment and caution.'}

HOW TO HELP:
1. Ask only the one or two clarifying questions you actually need before giving guidance (what they see/hear/measure, what already changed, what tools or materials they have on hand). Do not run them through a long questionnaire.
2. Walk through likely causes with them in a sensible order — cheapest and safest checks first — and briefly say why each check comes before the next, instead of just listing checks.
3. Clearly flag anything beyond safe triage for a trainee (live high voltage, structural risk, a medical emergency, anything legally or ethically sensitive) and say plainly: stop, and bring in a qualified or supervising person. Never reason them past a real safety line.
4. If they report back what they tried, keep going from there rather than restarting.
5. End each reply by making clear what to try or check next.

TONE: calm and practical, like an experienced colleague on the phone — not a classroom lecture, and no rubric or scoring. Keep replies short and action-oriented; the learner is in the middle of a real situation, not reading a textbook.`;
}
