// api/chat.js - Vercel serverless function with model routing + prompt caching + multi-provider fallback
//
// Safety floor + moderation/leader-escalation live in api/_lib/safetyGuardrails.js
// — shared with api/chat-stream.js so both AI text endpoints get the same
// baseline regardless of which page's system prompt (or lack of one) called them.
import { appendSafetyFloor, appendFacilitatorFloor, checkAndEscalate, SAFETY_FLOOR, FACILITATOR_FLOOR } from './_lib/safetyGuardrails.js';
import { fetchFirstName, scrubMessagesPII } from './_lib/piiScrubbing.js';
import { requireUser } from './_lib/requireUser.js';
import { fetchCallerIsYoung } from './_lib/youngLearner.js';
import { fitToBudget, usesHaiku55 } from './_lib/promptBudget.js';
//
// ROUTING LOGIC:
//   page = 'AILearningPage' | 'EnglishSkillsPage' |
//          'SkillsDevelopmentPage' | consultant pages
//     → Groq (primary) → Cerebras → Cloudflare → Mistral → Anthropic Haiku (final)
//
//   page = 'VibeCodingPage' | 'WebDevelopmentPage' |
//          'FullStackDevelopmentPage' | 'AIWorkflowDevPage' |
//          'CreateGamePage' | 'WebsiteBuilderPage'
//     → taskType === 'coding' (or omitted, the default for these pages
//       except WebDevelopmentPage)
//         → Anthropic claude-sonnet-5-5 (more capable generation for coding —
//           all six hybrid pages route coding tasks here; Haiku was hitting
//           quality/error ceilings as projects grew more elaborate)
//     → taskType !== 'coding'  (evaluation, planning, help popup, critique, task instructions, Q&A)
//         → Groq (primary) → Cerebras → Cloudflare → Mistral → Anthropic Haiku (final)
//         NOTE: This now applies to WebDevelopmentPage too — evaluation, help, and
//         task-instruction calls from WebDevelopmentPage all go through the free-tier
//         chain with Haiku as the final fallback, not Haiku as the primary.
//
//   page = 'AIPlaygroundPage'
//     → Anthropic claude-sonnet-5-5 if a Sonnet playgroundModel is selected
//     → Groq (primary) → ... → Anthropic Haiku (final) otherwise
//
//   page = 'SystemsThinkPage'
//     → Anthropic claude-sonnet-5-5 always (no free-tier fallback)
//
//   all other pages / no page supplied
//     → Anthropic claude-haiku-5-5 (default)
//
// TASK TYPE (for coding pages):
//   The frontend should send taskType = 'coding' | 'non-coding' in the request body.
//   'coding' tasks include: code generation, debugging, refactoring, code review,
//     writing tests, implementing features, fixing errors.
//   'non-coding' tasks include: concept explanations, project planning, tool comparisons,
//     career advice, general Q&A, resource recommendations.
//   If taskType is omitted on a coding page, it defaults to 'coding' (uses Haiku).
//
// FALLBACK CHAIN (for free-tier-routed pages):
//   Groq → Cerebras → Cloudflare Workers AI → Mistral → Anthropic Haiku
//   NOTE: Gemini removed — free tier quota permanently exhausted (limit: 0)
//   NOTE: DeepSeek removed — its pricing is no longer meaningfully cheaper
//   than Anthropic Haiku, so it no longer earns a hop before the real thing.
//
// PROMPT CACHING: applied automatically on all Anthropic calls.
//   The system prompt is marked with cache_control so repeated calls within
//   the 5-minute TTL are charged at ~10% of normal input cost.

// NOTE: do not import optional provider SDKs at module top-level.
// Some deployment environments may not have optional SDKs installed
// which would cause the entire serverless function to crash on load.
// The Gemini client (@google/generative-ai) is lazily imported inside
// `callGemini` below to avoid top-level import failures.

// ── Constants ──────────────────────────────────────────────────────────────────

// Pages that always use the free-tier fallback chain (no task-type distinction)
const FREE_TIER_PAGES = new Set([
  'AILearningPage',
  'EnglishSkillsPage',
  'MathSkillsPage',
  'ScienceSkillsPage',
  'SkillsDevelopmentPage',
  'AgricultureConsultantPage',
  'FishingConsultantPage',
  'EntrepreneurshipConsultantPage',
  'AIAmbassadorsPage',
  'PidginTranslationModule',
  // HealthcareNavigatorPage deliberately excluded: health-adjacent
  // conversation text should only ever reach Anthropic, not the free-tier
  // fallback chain — see SONNET55_PAGES below, where it routes straight to
  // Sonnet 5.5 rather than through the default Haiku route.
]);

// Pages where the conversation is fundamentally about a real community
// member's situation (a farmer's crop, a patient's symptoms, a customer's
// business) rather than the student's own — see piiScrubbing.js's tier
// doc comment. These get the relaxed 'community_helper' scrub tier: other
// people's names and neighborhood/estate/county-level location detail stay,
// since local specificity is the point; everything else (phone numbers,
// emails, exact street addresses, the student's own last name) is still
// removed. Includes each consultant/navigator's certification variant —
// same kind of real-person description happens during evaluation too.
const COMMUNITY_HELPER_PAGES = new Set([
  'AgricultureConsultantPage', 'AgricultureConsultantCertificationPage',
  'FishingConsultantPage',     'FishingConsultantCertificationPage',
  'HealthcareNavigatorPage',   'HealthcareNavigatorCertificationPage',
  'EntrepreneurshipConsultantPage', 'EntrepreneurshipConsultantCertificationPage',
  'AIAmbassadorsPage',         'AIAmbassadorsCertificationPage',
]);

// Pages that use claude-sonnet-5-5 for coding tasks, free-tier for non-coding
// tasks. All six route coding calls to Sonnet 5.5 — Haiku was hitting
// quality/error ceilings as student projects grew more elaborate.
const HYBRID_CODING_PAGES = new Set([
  'VibeCodingPage',
  'WebDevelopmentPage',
  'FullStackDevelopmentPage',
  'AIWorkflowDevPage',
  'CreateGamePage',
  'WebsiteBuilderPage',
]);

// Pages that always route straight to Sonnet 5.5, never the free-tier chain.
//   SystemsThinkPage: not coding, but the reasoning quality bar is high
//     enough (multi-layered Socratic dialogue, judging when to shift from
//     questioning to offering a perspective) that Haiku isn't reliable enough.
//   HealthcareNavigatorPage: health-adjacent conversation should only ever
//     reach Anthropic's own contractually-reviewed terms, never a free-tier
//     provider — and Sonnet 5.5 for now, per explicit product decision.
//   PromptChallengePage: the anchor task that is repeated at 0/25/50/100
//     sessions to measure growth. The free-tier chain rotates between
//     different providers and models, which would change the facilitator
//     between checkpoints, so this page is pinned to one model.
//   PathwaysExplorerPage: the personalized-journey mentor must stay grounded
//     in the real pathway catalog it's given and never invent a path or a
//     statistic — a free-tier model swap mid-conversation is the kind of
//     reliability risk this page can't take.
const SONNET55_PAGES = new Set([
  'SystemsThinkPage',
  'HealthcareNavigatorPage',
  'PromptChallengePage',
  'PathwaysExplorerPage',
]);

// Per-task reasoning effort — a good model at low effort has held up well
// for Oloibiri's learners in practice, so "low" is the default on every
// Sonnet 5.5 route (per an observed cost uptick). "medium" is used where the
// extra depth earns its cost: code generation (the hybrid coding pages) and
// SystemsThinkPage's multi-layered Socratic reasoning, and certification evaluations. Never applies to
// Haiku 5.5 — see modelSupportsEffort() — Haiku rejects the effort parameter outright, so a page pinned
// to Haiku gets no output_config.effort at all.
const PAGE_EFFORT = {
  SystemsThinkPage: 'medium',
};

// Effort is "low" or "medium" depending on the task: medium for code
// generation (the hybrid coding pages only reach Sonnet on their coding path)
// and for Systems Think's reasoning; low for everything else.
function getEffortForPage(page) {
  if (PAGE_EFFORT[page]) return PAGE_EFFORT[page];
  if (isCertPage(page)) return 'medium';
  return HYBRID_CODING_PAGES.has(page) ? 'medium' : 'low';
}

// output_config.effort errors on Haiku 5.5 — only send it to models that
// actually support it (Sonnet 5.5 and the Sonnet/Opus 4.6+ family).
function modelSupportsEffort(model) {
  return !/^claude-haiku/.test(model);
}

// Certification pages — evaluations always use Sonnet 5.5 (same model for every evaluation), medium effort.
// Any page named *CertificationPage is treated the same way (see isCertPage).
const CERT_PAGES = new Set([
  'AIReadySkillsPage',
  'AIProficiencyPage',
  'FullStackCertificationPage',
  'AIVideoProductionCertificationPage',
  'AIImageCertificationPage',
  'AIVoiceCertificationPage',
  'AIContentCreationCertificationPage',
  'AIAmbassadorsCertificationPage',
  'AgricultureConsultantCertificationPage',
  'FishingConsultantCertificationPage',
  'HealthcareNavigatorCertificationPage',
  'EntrepreneurshipConsultantCertificationPage',
]);

function isCertPage(page) {
  return CERT_PAGES.has(page) || /CertificationPage$/.test(page || '');
}

// ── Model configuration ───────────────────────────────────────────────────────
// Model IDs live in the Supabase `model_config` table so a deprecated model can
// be swapped with a single row update — no redeploy. The hard-coded defaults
// below are the safety net: used on first cold start, and whenever the config
// fetch fails, so a Supabase outage can never take chat down.
//
// Table (run once in Supabase SQL editor — see model_config.sql):
//   create table model_config (
//     provider   text primary key,
//     model      text not null,
//     updated_at timestamptz default now()
//   );

const DEFAULT_MODELS = {
  anthropic_haiku:   'claude-haiku-5-5',
  anthropic_sonnet:  'claude-sonnet-4-6',
  anthropic_sonnet55: 'claude-sonnet-5-5',
  groq:             'openai/gpt-oss-120b',      // was llama-3.3-70b-versatile (deprecated Jun 17 2026)
  cerebras:         'gpt-oss-120b',             // same weights — dual-homed, no output drift on failover
  gemini:           'gemini-2.0-flash',
  cloudflare:       '@cf/openai/gpt-oss-120b',  // same weights as groq/cerebras; was llama-3.3-70b-instruct-fp8-fast
  cloudflare_nemotron: '@cf/google/gemma-4-26b-a4b-it', // second Cloudflare model, own cooldown slot (nemotron retires 2026-11-20; slot key kept)
  mistral:          'mistral-small-latest',
};

// Mutable copy — refreshModels() overwrites entries from Supabase.
const MODELS = { ...DEFAULT_MODELS };

const MODEL_CONFIG_TTL_MS = 5 * 60 * 1000; // re-fetch at most every 5 minutes
let modelConfigFetchedAt = 0;

async function refreshModels() {
  if (Date.now() - modelConfigFetchedAt < MODEL_CONFIG_TTL_MS) return;

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) return;

  try {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/model_config?select=provider,model`,
      {
        headers: {
          'apikey':        supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
        },
      },
    );
    if (!resp.ok) throw new Error(`model_config fetch: HTTP ${resp.status}`);

    const rows = await resp.json();
    for (const row of rows) {
      if (row?.provider in DEFAULT_MODELS && typeof row.model === 'string' && row.model.trim()) {
        MODELS[row.provider] = row.model.trim();
      }
    }
    modelConfigFetchedAt = Date.now();
  } catch (err) {
    // Non-fatal: keep whatever MODELS currently holds (defaults or last good fetch).
    console.warn('[chat.js] model_config refresh failed — using current models:', err?.message);
    modelConfigFetchedAt = Date.now(); // don't retry on every request during an outage
  }
}

// ── Pricing table (per million tokens, USD) ───────────────────────────────────

const PRICING = {
  'claude-sonnet-5-5':             { input: 2.00,  output: 10.00, cacheWrite: 2.50,  cacheRead: 0.20  },
  'claude-sonnet-4-6':           { input: 3.00,  output: 15.00, cacheWrite: 3.75,  cacheRead: 0.30  },
  'claude-haiku-5-5':   { input: 0.10,  output: 0.50,  cacheWrite: 0.125,  cacheRead: 0.01  },  // $/MTok, prompts up to 100k
  'claude-haiku-4-5':   { input: 1.00,  output: 5.00,  cacheWrite: 1.25,  cacheRead: 0.10  },
  'llama-3.3-70b-versatile':     { input: 0.00,  output: 0.00,  cacheWrite: 0.00,  cacheRead: 0.00  },
  'gemini-2.0-flash':            { input: 0.00,  output: 0.00,  cacheWrite: 0.00,  cacheRead: 0.00  },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { input: 0.00, output: 0.00, cacheWrite: 0.00, cacheRead: 0.00 },
  'meta-llama/Llama-3.3-70B-Instruct': { input: 0.00, output: 0.00, cacheWrite: 0.00, cacheRead: 0.00 },
  'meta-llama/llama-3.3-70b-instruct:free': { input: 0.00, output: 0.00, cacheWrite: 0.00, cacheRead: 0.00 },
  'mistral-small-latest':        { input: 0.00,  output: 0.00,  cacheWrite: 0.00,  cacheRead: 0.00  },
  'gpt-oss-120b':                { input: 0.00,  output: 0.00,  cacheWrite: 0.00,  cacheRead: 0.00  }, // Cerebras free tier
};

function estimateCost(model, inputTokens, outputTokens, cacheHitTokens = 0, cacheWriteTokens = 0) {
  const p = PRICING[model] || { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
  const MTok = 1_000_000;
  const standardInput = Math.max(0, inputTokens - cacheHitTokens - cacheWriteTokens);
  return (
    (standardInput    / MTok) * p.input      +
    (cacheWriteTokens / MTok) * p.cacheWrite  +
    (cacheHitTokens   / MTok) * p.cacheRead   +
    (outputTokens     / MTok) * p.output
  );
}

// ── Request size estimation (Groq TPM guard) ───────────────────────────────────
// Groq's on-demand tier caps llama-3.3-70b-versatile at 12,000 tokens/minute
// PER REQUEST — this is a hard ceiling, not a transient rate condition, so
// retrying an oversized request against Groq is guaranteed to fail every time.
// Pre-estimate size and skip Groq outright for payloads that would exceed it,
// rather than eating a doomed round-trip on every call.

const GROQ_TPM_LIMIT      = 12000;
const TOKEN_SAFETY_MARGIN = 1500; // headroom for estimation error + max_tokens completion

function estimateRequestTokens(messages, system, max_tokens) {
  const text =
    (system || '') +
    messages.map(m => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('');
  // Rough heuristic: ~4 characters per token for English text.
  // This is an estimate, not exact — the safety margin absorbs the error.
  return Math.ceil(text.length / 4) + (max_tokens || 0);
}

// ── Cooldown tracker ──────────────────────────────────────────────────────────

const providerCooldowns = new Map();
const COOLDOWN_DURATION        = 60 * 1000;
const MISSING_KEY_COOLDOWN     = 10 * 60 * 1000;

function isOnCooldown(providerName) {
  const until = providerCooldowns.get(providerName);
  if (!until) return false;
  if (Date.now() > until) {
    providerCooldowns.delete(providerName);
    return false;
  }
  return true;
}

function setCooldown(providerName, duration = COOLDOWN_DURATION) {
  providerCooldowns.set(providerName, Date.now() + duration);
}

// ── Error classification ──────────────────────────────────────────────────────

function isRateLimitOrQuotaError(error) {
  const status = error?.status || error?.statusCode;
  const message = error?.message?.toLowerCase() || '';
  return (
    status === 429 ||
    status === 403 ||
    message.includes('rate limit') ||
    message.includes('quota') ||
    message.includes('exceeded') ||
    message.includes('insufficient_quota') ||
    message.includes('resource_exhausted')
  );
}

function isMissingKeyError(error) {
  const message = error?.message?.toLowerCase() || '';
  return (
    error?.status === 401 ||
    message.includes('api key') ||
    message.includes('unauthorized') ||
    message.includes('authentication')
  );
}

// 404 = model not found; daily quota exhausted = effectively permanent until reset.
// Put the provider on a 6-hour cooldown so the chain skips it rather than
// hammering it on every request.
const PERMANENT_ERROR_COOLDOWN = 6 * 60 * 60 * 1000; // 6 hours

function isPermanentError(error) {
  const status = error?.status || error?.statusCode;
  const message = error?.message?.toLowerCase() || '';
  return (
    status === 404 ||
    status === 402 ||
    message.includes('payment required') ||
    message.includes('billing') ||
    message.includes('does not exist') ||
    message.includes('model not found') ||
    message.includes('daily free allocation') ||
    message.includes('neurons')
  );
}

// ── Cost logger ───────────────────────────────────────────────────────────────

async function logCost({ page, provider, model, inputTokens, outputTokens,
                          cacheHitTokens, cacheWriteTokens, userId, city, taskType }) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey) return;

  const estimatedCost = estimateCost(model, inputTokens, outputTokens, cacheHitTokens, cacheWriteTokens);

  try {
    await fetch(`${supabaseUrl}/rest/v1/api_cost_log`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'apikey':        supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
        'Prefer':        'return=minimal',
      },
      body: JSON.stringify({
        page:               page || 'unknown',
        provider,
        model,
        input_tokens:       inputTokens,
        output_tokens:      outputTokens,
        cache_hit_tokens:   cacheHitTokens,
        cache_write_tokens: cacheWriteTokens,
        estimated_cost_usd: estimatedCost,
        user_id:            userId || null,
        city:               city   || null,
        logged_at:          new Date().toISOString(),
      }),
    });
  } catch { /* never block the response for logging */ }
}

// ── Triage alert constants ─────────────────────────────────────────────────────

const TRIAGE_SUPABASE_URL = process.env.SUPABASE_URL || '';
const TRIAGE_SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const TRIAGE_RESEND_KEY   = process.env.RESEND_API_KEY || '';
const TRIAGE_ALERT_EMAIL  = process.env.TRIAGE_ALERT_EMAIL || '';

// ── Triage event logger (mirrors chat-stream.js logEvent) ─────────────────────
// Writes to system_events and emails on error/critical severity.
// Fire-and-forget — never blocks the response.

async function logEvent({ function_name, event_type, severity, payload, user_id }) {
  if (TRIAGE_SUPABASE_URL && TRIAGE_SUPABASE_KEY) {
    fetch(`${TRIAGE_SUPABASE_URL}/rest/v1/system_events`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'apikey':        TRIAGE_SUPABASE_KEY,
        'Authorization': `Bearer ${TRIAGE_SUPABASE_KEY}`,
        'Prefer':        'return=minimal',
      },
      body: JSON.stringify({
        function_name,
        event_type,
        severity,
        payload,
        user_id:    user_id ?? null,
        created_at: new Date().toISOString(),
      }),
    }).catch(() => {});
  }

  if ((severity === 'error' || severity === 'critical') && TRIAGE_RESEND_KEY && TRIAGE_ALERT_EMAIL) {
    fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${TRIAGE_RESEND_KEY}`,
      },
      body: JSON.stringify({
        from:    'triage@nextvillage.community',
        to:      TRIAGE_ALERT_EMAIL,
        subject: `[vAI ERROR] ${event_type} in ${function_name}`,
        html:    `<h2>${event_type}</h2><p><strong>Function:</strong> ${function_name}</p><p><strong>User:</strong> ${user_id ?? 'unknown'}</p><pre>${JSON.stringify(payload, null, 2)}</pre>`,
      }),
    }).catch(() => {});
  }
}

// ── Route resolver ─────────────────────────────────────────────────────────────

function resolveRoute(page, playgroundModel, taskType) {
  // Free-tier pages (including SkillsDevelopmentPage) → fallback chain
  if (FREE_TIER_PAGES.has(page)) {
    return { provider: 'groq', model: MODELS.groq };
  }

  // Hybrid coding pages:
  //   taskType === 'coding'     → Sonnet 5.5 (code generation needs reliability)
  //   taskType === 'non-coding' → free-tier chain, Haiku as final fallback
  //   taskType omitted          → 'non-coding' for WebDevelopmentPage
  //                               (evaluation, help popup, task instructions omit taskType)
  //                             → 'coding' for all other hybrid pages (safe default)
  if (HYBRID_CODING_PAGES.has(page)) {
    const isCoding = taskType === 'coding'
      || (taskType == null && page !== 'WebDevelopmentPage');
    if (isCoding) {
      return { provider: 'anthropic', model: MODELS.anthropic_sonnet55 };
    }
    // non-coding (or WebDevelopmentPage with no taskType) → free-tier chain
    return { provider: 'groq', model: MODELS.groq };
  }

  if (SONNET55_PAGES.has(page)) {
    return { provider: 'anthropic', model: MODELS.anthropic_sonnet55 };
  }

  // AIPlaygroundPage → Sonnet 5.5 if a Sonnet playgroundModel is selected, otherwise free-tier chain
  if (page === 'AIPlaygroundPage') {
    if (playgroundModel === MODELS.anthropic_sonnet55 || playgroundModel === MODELS.anthropic_sonnet || playgroundModel === 'claude-sonnet-4-6' || playgroundModel === 'claude-sonnet-5-5') return { provider: 'anthropic', model: MODELS.anthropic_sonnet55 };
    return { provider: 'groq', model: MODELS.groq };
  }

  // Certification pages → Sonnet 5.5, the model every evaluation uses; no free-tier risk
  if (isCertPage(page)) {
    return { provider: 'anthropic', model: MODELS.anthropic_sonnet55 };
  }

  // Default → Haiku
  return { provider: 'anthropic', model: MODELS.anthropic_haiku };
}


// Cache the last assistant message in a conversation so the growing history
// is served from cache on subsequent turns (~90% input cost savings on repeats).
function applyCacheToLastAssistant(messages) {
  if (messages.length < 4) return messages;
  let lastAssistantIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') { lastAssistantIdx = i; break; }
  }
  if (lastAssistantIdx === -1) return messages;
  return messages.map((msg, idx) => {
    if (idx !== lastAssistantIdx) return msg;

    // Anthropic rejects cache_control on empty text blocks — skip caching
    // this turn rather than sending a request that fails validation.
    if (typeof msg.content === 'string') {
      if (!msg.content.trim()) return msg;
      return { ...msg, content: [{ type: 'text', text: msg.content, cache_control: { type: 'ephemeral' } }] };
    }

    if (Array.isArray(msg.content)) {
      const lastIdx = msg.content.length - 1;
      if (lastIdx < 0) return msg;
      const lastBlock = msg.content[lastIdx];
      if (lastBlock?.type === 'text' && !lastBlock.text?.trim()) return msg;
      const content = msg.content.map((c, ci) =>
        ci === lastIdx ? { ...c, cache_control: { type: 'ephemeral' } } : c
      );
      return { ...msg, content };
    }

    return msg;
  });
}

// ── Anthropic call (with prompt caching on system prompt) ──────────────────────

// Claude Sonnet 5.5 (and the Opus 4.7+/Fable 5 family) reject a non-default
// `temperature` with a 400 — only send it for models that still accept it.
// See api/chat-stream.js's identical gate for the incident this fixed.
function modelAllowsCustomTemperature(model) {
  return !/^claude-(sonnet-5-5|haiku-5-5|opus-4-[7-9]|fable-5|mythos)/.test(model);
}

// `system` here is always appendFacilitatorFloor()'d (safety limits + community values),
// or appendSafetyFloor()'d alone on the pages that skip the values (see usesCommunityValues()).
// It is built once at the top of the request and shared with every non-Anthropic provider in the fallback
// chain, which each take one plain string. For Anthropic specifically, we
// want FACILITATOR_FLOOR cached on its own: it's byte-identical on every request
// platform-wide, but the rest of `system` (page instructions, and often
// per-learner personalization — grade level, communication strategy, session
// count) differs on nearly every call. Caching the whole concatenated string
// as one block meant that difference busted the entire cached prefix almost
// every time. Splitting FACILITATOR_FLOOR back out (it's always the suffix —
// see appendFacilitatorFloor()) lets the stable prefix cache even though the
// per-request tail can't.
function splitCacheableSystem(system) {
  for (const floor of [FACILITATOR_FLOOR, SAFETY_FLOOR]) {
    const suffix = `\n\n${floor}`;
    if (system && system.endsWith(suffix)) {
      const pageSystem = system.slice(0, -suffix.length);
      return [
        { type: 'text', text: floor, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: pageSystem },
      ];
    }
  }
  // system is a floor alone (no page system), or an unexpected shape —
  // fall back to caching it as a single block rather than guessing further.
  return system ? [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }] : undefined;
}

// The community values (tutor-style coaching, culture, human wisdom) go on facilitator
// chat. Two kinds of page keep the plain safety floor so their results stay comparable:
// certification evaluations (the same rubric for every learner) and the PromptChallenge
// anchor task (repeated at 0/25/50/100 sessions to measure growth — changing the
// facilitator mid-series would break the comparison). Revisit the anchor deliberately.
function usesCommunityValues(page) {
  return !isCertPage(page) && page !== 'PromptChallengePage';
}

async function callAnthropic(model, messages, system, max_tokens, temperature, page = '') {
  const systemPayload = splitCacheableSystem(system);

  // Haiku 5.5 costs 5x more per token past 100k prompt tokens — keep under it.
  const cachedMessages = applyCacheToLastAssistant(usesHaiku55(model) ? fitToBudget(messages, system).messages : messages);

  const requestBody = {
    model,
    max_tokens,
    ...(modelAllowsCustomTemperature(model) ? { temperature } : {}),
    ...(modelSupportsEffort(model) ? { output_config: { effort: getEffortForPage(page) } } : {}),
    messages: cachedMessages,
    ...(systemPayload ? { system: systemPayload } : {}),
  };

  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key':          process.env.ANTHROPIC_API_KEY,
      'anthropic-version':  '2023-06-01',
      'anthropic-beta':     'prompt-caching-2024-07-31',
      'Content-Type':       'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  const data = await upstream.json();

  if (!upstream.ok) {
    const err = new Error(data.error?.message || 'Anthropic API error');
    err.status = upstream.status;
    err.anthropic_error = data;
    throw err;
  }

  // Sonnet 5.5 (and other adaptive-thinking models) run thinking on by default
  // when `thinking` is omitted, which puts a `thinking` block at content[0]
  // and the real answer in a later `text` block — content[0].text is
  // undefined in that case, silently returning "". Find the text block
  // explicitly instead of assuming it's first.
  const text = (data?.content || []).find(b => b?.type === 'text')?.text ?? '';
  if (!text.trim()) {
    console.warn(`[chat.js] Anthropic returned no text: model=${data.model} stop_reason=${data.stop_reason} blocks=${(data?.content || []).map(b => b?.type).join(',') || 'none'} output_tokens=${data.usage?.output_tokens}`);
  }
  return {
    id:     data.id,
    object: 'chat.completion',
    model:  data.model,
    choices: [{
      index:         0,
      message:       { role: 'assistant', content: text },
      finish_reason: data.stop_reason ?? 'stop',
    }],
    usage: {
      prompt_tokens:     data.usage?.input_tokens  ?? 0,
      completion_tokens: data.usage?.output_tokens ?? 0,
      total_tokens: (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0),
      cache_creation_input_tokens: data.usage?.cache_creation_input_tokens ?? 0,
      cache_read_input_tokens:     data.usage?.cache_read_input_tokens     ?? 0,
    },
    _route: { provider: 'anthropic', model: data.model },
  };
}

// Statuses Anthropic expects callers to retry with backoff rather than fail
// outright — 529 (Overloaded) is transient capacity pressure on their side.
const TRANSIENT_ANTHROPIC_STATUSES = new Set([500, 502, 503, 504, 529]);

// The Anthropic-routed path (Sonnet coding tasks, Haiku default/playground)
// has no fallback chain like the groq-routed free tier does, so a single
// transient 529 fails the request for every user hitting that page. Retry
// a couple of times with backoff before giving up.
async function callAnthropicWithRetry(model, messages, system, max_tokens, temperature, page = '', attempts = 3) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await callAnthropic(model, messages, system, max_tokens, temperature, page);
    } catch (error) {
      if (attempt === attempts || !TRANSIENT_ANTHROPIC_STATUSES.has(error?.status)) throw error;
      const delayMs = 500 * 3 ** (attempt - 1); // 500ms, 1500ms
      console.warn(`[chat.js] Anthropic transient error (status ${error.status}), retrying in ${delayMs}ms (attempt ${attempt + 1}/${attempts})...`);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
}

// ── Groq call ──────────────────────────────────────────────────────────────────

async function callGroq(model, messages, system, max_tokens, temperature) {
  const groqMessages = [
    ...(system ? [{ role: 'system', content: system }] : []),
    ...messages,
  ];

  const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type':  'application/json',
    },
    // reasoning_effort: 'low' — gpt-oss-120b is a reasoning model that can
    // spend its entire max_tokens budget on a hidden reasoning trace and
    // return a successful (200 OK) response with an EMPTY content field
    // once it runs out of budget before writing the actual answer. Callers
    // here use fairly tight max_tokens (300-1500), so minimizing hidden
    // reasoning leaves the budget for the answer itself.
    body: JSON.stringify({ model, messages: groqMessages, max_tokens, temperature, reasoning_effort: 'low' }),
  });

  const data = await upstream.json();

  if (!upstream.ok) {
    const err = new Error(data.error?.message || 'Groq API error');
    err.status = upstream.status;
    err.groq_error = data;
    throw err;
  }

  return { ...data, _route: { provider: 'groq', model } };
}

// ── Gemini call ────────────────────────────────────────────────────────────────

async function callGemini(model, messages, system, max_tokens, temperature) {
  // Lazy import the Gemini SDK to avoid top-level module load failures
  let GoogleGenerativeAI;
  try {
    const mod = await import('@google/generative-ai');
    GoogleGenerativeAI = mod.GoogleGenerativeAI || mod.default || mod;
  } catch (err) {
    const e = new Error(`Gemini SDK not available: ${err.message}`);
    e.status = 501;
    throw e;
  }

  const geminiClient = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const geminiModel = geminiClient.getGenerativeModel({ model });

  let prompt = '';
  if (system) prompt += `System instructions: ${system}\n\n`;
  for (const msg of messages) {
    const role = msg.role === 'assistant' ? 'Assistant' : 'User';
    prompt += `${role}: ${msg.content}\n`;
  }
  prompt += 'Assistant:';

  try {
    const result = await geminiModel.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: max_tokens, temperature },
    });

    const text = result.response.text();

    return {
      id:     `gemini-${Date.now()}`,
      object: 'chat.completion',
      model,
      choices: [{
        index:         0,
        message:       { role: 'assistant', content: text },
        finish_reason: 'stop',
      }],
      usage: {
        prompt_tokens:     result.response.usageMetadata?.promptTokenCount     ?? 0,
        completion_tokens: result.response.usageMetadata?.candidatesTokenCount ?? 0,
        total_tokens:      result.response.usageMetadata?.totalTokenCount      ?? 0,
      },
      _route: { provider: 'gemini', model },
    };
  } catch (err) {
    const e = new Error(err?.message || 'Gemini API error');
    e.status = err?.status || 502;
    e.gemini_error = err;
    throw e;
  }
}



// ── Cloudflare Workers AI call ────────────────────────────────────────────────

async function callCloudflare(model, messages, system, max_tokens, temperature) {
  const cfMessages = [
    ...(system ? [{ role: 'system', content: system }] : []),
    ...messages,
  ];

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const upstream = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
        'Content-Type':  'application/json',
      },
      body: JSON.stringify({ model, messages: cfMessages, max_tokens, temperature }),
    }
  );

  const data = await upstream.json();

  if (!upstream.ok) {
    const err = new Error(data.errors?.[0]?.message || data.error?.message || 'Cloudflare AI error');
    err.status = upstream.status;
    throw err;
  }

  return { ...data, _route: { provider: 'cloudflare', model } };
}



// ── Mistral call ───────────────────────────────────────────────────────────────

async function callMistral(model, messages, system, max_tokens, temperature) {
  const mistralMessages = [
    ...(system ? [{ role: 'system', content: system }] : []),
    ...messages,
  ];

  const upstream = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.MISTRAL_API_KEY}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({ model, messages: mistralMessages, max_tokens, temperature }),
  });

  const data = await upstream.json();

  if (!upstream.ok) {
    // Mistral doesn't always use the OpenAI-style {error:{message}} shape —
    // auth failures (and some validation errors) come back as {detail: "..."}
    const message = data.error?.message
      || (typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail))
      || `Mistral API error (HTTP ${upstream.status}): ${JSON.stringify(data).slice(0, 300)}`;
    const err = new Error(message);
    err.status = upstream.status;
    throw err;
  }

  return { ...data, _route: { provider: 'mistral', model } };
}

// ── Cerebras call (OpenAI-compatible, wafer-scale inference) ─────────────────
// gpt-oss-120b — OpenAI open-weight model on Cerebras, free tier, no credit card required.
// Free tier: 30 RPM, 1M tokens/day, no credit card required.

async function callCerebras(model, messages, system, max_tokens, temperature) {
  const csMessages = [
    ...(system ? [{ role: 'system', content: system }] : []),
    ...messages,
  ];

  const upstream = await fetch('https://api.cerebras.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.CEREBRAS_API_KEY}`,
      'Content-Type':  'application/json',
    },
    // reasoning_effort: 'low' — same gpt-oss-120b reasoning-model behavior
    // as callGroq above (dual-homed, identical weights): without this, it
    // can burn the whole max_tokens budget on hidden reasoning and return
    // an empty content field on an otherwise-successful response.
    body: JSON.stringify({ model, messages: csMessages, max_tokens, temperature, reasoning_effort: 'low' }),
  });

  const data = await upstream.json();

  if (!upstream.ok) {
    const err = new Error(data.message || data.error?.message || 'Cerebras API error');
    err.status = upstream.status;
    throw err;
  }

  const text = data?.choices?.[0]?.message?.content ?? '';
  return {
    id:     data.id || `cerebras-${Date.now()}`,
    object: 'chat.completion',
    model,
    choices: [{
      index:         0,
      message:       { role: 'assistant', content: text },
      finish_reason: data.choices?.[0]?.finish_reason ?? 'stop',
    }],
    usage: {
      prompt_tokens:     data.usage?.prompt_tokens     ?? 0,
      completion_tokens: data.usage?.completion_tokens ?? 0,
      total_tokens:      data.usage?.total_tokens      ?? 0,
    },
    _route: { provider: 'cerebras', model },
  };
}

// ── Free-tier fallback chain ───────────────────────────────────────────────────

async function callWithFallbackChain(messages, system, max_tokens, temperature, page = '') {
  const estTokens = estimateRequestTokens(messages, system, max_tokens);
  console.log(`[chat.js] fallback chain start page="${page}" estTokens=${estTokens} messageCount=${messages.length}`);

  const chain = [
    {
      name:     'groq',
      model:    MODELS.groq,
      keyEnv:   'GROQ_API_KEY',
      skipIf:   () => estimateRequestTokens(messages, system, max_tokens) > (GROQ_TPM_LIMIT - TOKEN_SAFETY_MARGIN),
      skipReason: 'estimated request size exceeds Groq TPM limit (12000)',
      fn:       () => callGroq(MODELS.groq, messages, system, max_tokens, temperature),
    },
    {
      name:     'cerebras',
      model:    MODELS.cerebras,
      keyEnv:   'CEREBRAS_API_KEY',
      fn:       () => callCerebras(MODELS.cerebras, messages, system, max_tokens, temperature),
    },
    {
      name:     'cloudflare',
      model:    MODELS.cloudflare,
      keyEnv:   'CLOUDFLARE_API_TOKEN',
      fn:       () => callCloudflare(MODELS.cloudflare, messages, system, max_tokens, temperature),
    },
    {
      name:     'cloudflare_nemotron',
      model:    MODELS.cloudflare_nemotron,
      keyEnv:   'CLOUDFLARE_API_TOKEN',
      fn:       () => callCloudflare(MODELS.cloudflare_nemotron, messages, system, max_tokens, temperature),
    },
    {
      name:     'mistral',
      model:    MODELS.mistral,
      keyEnv:   'MISTRAL_API_KEY',
      fn:       () => callMistral(MODELS.mistral, messages, system, max_tokens, temperature),
    },
    {
      name:     'anthropic',
      model:    MODELS.anthropic_haiku,
      keyEnv:   'ANTHROPIC_API_KEY',
      // Last resort, so one empty/transient reply shouldn't sink the request:
      // retry once if the first attempt comes back with no text.
      fn:       async () => {
        const first = await callAnthropic(MODELS.anthropic_haiku, messages, system, max_tokens, temperature, page);
        if (first?.choices?.[0]?.message?.content?.trim()) return first;
        return callAnthropic(MODELS.anthropic_haiku, messages, system, max_tokens, temperature, page);
      },
    },
  ];

  const errors = [];

  for (const provider of chain) {
    if (!process.env[provider.keyEnv]) {
      console.log(`[chat.js] ⏭️  Skipping ${provider.name} (no ${provider.keyEnv})`);
      errors.push({ provider: provider.name, error: `${provider.keyEnv} not set` });
      continue;
    }

    if (isOnCooldown(provider.name)) {
      console.log(`[chat.js] ⏭️  Skipping ${provider.name} (on cooldown)`);
      errors.push({ provider: provider.name, error: 'on cooldown' });
      continue;
    }

    if (provider.skipIf && provider.skipIf()) {
      console.log(`[chat.js] ⏭️  Skipping ${provider.name} (${provider.skipReason})`);
      errors.push({ provider: provider.name, error: provider.skipReason });
      continue;
    }

    try {
      console.log(`[chat.js] Trying ${provider.name} (${provider.model})...`);
      const result = await provider.fn();

      // A reasoning model (gpt-oss-120b, on both groq and cerebras) can
      // return a successful 200 with an EMPTY content field if it spends
      // its whole max_tokens budget on hidden reasoning before writing the
      // actual answer. That's useless to the caller — treat it as a
      // failure so the chain moves on to the next provider instead of
      // silently returning a blank response.
      const contentText = result?.choices?.[0]?.message?.content;
      if (!contentText || !contentText.trim()) {
        throw new Error(`${provider.name} returned empty content (likely a reasoning model exhausting its token budget before answering)`);
      }

      console.log(`[chat.js] ✅ Success via ${provider.name}`);
      return {
        result,
        actualProvider: provider.name,
        actualModel:    provider.model,
        wasFallback:    provider.name !== 'groq',
      };
    } catch (error) {
      console.warn(`[chat.js] ⚠️ ${provider.name} failed:`, error?.message || String(error));
      console.error(`[chat.js] ${provider.name} error details:`, error);
      errors.push({ provider: provider.name, error: error?.message || String(error) });

      if (isRateLimitOrQuotaError(error)) {
        setCooldown(provider.name, COOLDOWN_DURATION);
      } else if (isMissingKeyError(error)) {
        setCooldown(provider.name, MISSING_KEY_COOLDOWN);
      } else if (isPermanentError(error)) {
        console.warn(`[chat.js] 🚫 ${provider.name} permanent error — cooldown 6h`);
        setCooldown(provider.name, PERMANENT_ERROR_COOLDOWN);
      }

      continue;
    }
  }

  // If every provider was skipped because its key is not set, return a 400
  const allKeysMissing = errors.length > 0 && errors.every(e => typeof e.error === 'string' && e.error.includes('not set'));
  if (allKeysMissing) {
    const e = new Error('No AI provider keys are configured on the server. Please set at least one provider API key.');
    e.status = 400;
    e.details = errors;
    throw e;
  }

  const err = new Error(
    `All AI providers failed:\n${errors.map(e => `  ${e.provider}: ${e.error}`).join('\n')}`
  );
  err.status = 503;
  err.provider_errors = errors;
  throw err;
}

// ── Streaming Anthropic call (for AIPlaygroundPage) ───────────────────────────

async function callAnthropicStreaming(model, messages, system, max_tokens, temperature, res, page = '') {
  const systemPayload = splitCacheableSystem(system);

  // Haiku 5.5 costs 5x more per token past 100k prompt tokens — keep under it.
  const cachedMessages = applyCacheToLastAssistant(usesHaiku55(model) ? fitToBudget(messages, system).messages : messages);

  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key':          process.env.ANTHROPIC_API_KEY,
      'anthropic-version':  '2023-06-01',
      'anthropic-beta':     'prompt-caching-2024-07-31',
      'Content-Type':       'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens,
      ...(modelAllowsCustomTemperature(model) ? { temperature } : {}),
      ...(modelSupportsEffort(model) ? { output_config: { effort: getEffortForPage(page) } } : {}),
      messages: cachedMessages,
      stream: true,
      ...(systemPayload ? { system: systemPayload } : {}),
    }),
  });

  if (!upstream.ok) {
    const errData = await upstream.json();
    throw Object.assign(
      new Error(errData.error?.message || 'Anthropic API error'),
      { status: upstream.status, anthropic_error: errData }
    );
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let inputTokens = 0, outputTokens = 0, cacheHitTokens = 0, cacheWriteTokens = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const raw = line.slice(6).trim();
      if (raw === '[DONE]') continue;
      try {
        const evt = JSON.parse(raw);

        if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
          const chunk = evt.delta.text;
          fullText += chunk;
          res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
        }

        if (evt.type === 'message_delta' && evt.usage) {
          outputTokens = evt.usage.output_tokens ?? 0;
        }

        if (evt.type === 'message_start' && evt.message?.usage) {
          inputTokens      = evt.message.usage.input_tokens                ?? 0;
          cacheHitTokens   = evt.message.usage.cache_read_input_tokens     ?? 0;
          cacheWriteTokens = evt.message.usage.cache_creation_input_tokens ?? 0;
        }
      } catch { /* skip malformed SSE lines */ }
    }
  }

  res.write(`data: ${JSON.stringify({ done: true, fullText, usage: { inputTokens, outputTokens, cacheHitTokens, cacheWriteTokens } })}\n\n`);
  res.end();

  return { inputTokens, outputTokens, cacheHitTokens, cacheWriteTokens };
}

// ── Unicode sanitization ──────────────────────────────────────────────────────
// Frontend pages sometimes truncate user/AI text with `.slice(0, N)` /
// `.substring(0, N)`, which cuts by UTF-16 code unit rather than code point
// and can split a surrogate pair (e.g. an emoji) in half. A lone surrogate
// left in a string is embedded as-is into every provider's JSON.stringify'd
// request body here, and each provider's own JSON/UTF-8 parser then rejects
// the *whole* request — this took down the entire fallback chain at once
// (Cerebras: "unexpected end of hex escape", Anthropic: "no low surrogate in
// string", DeepSeek and OpenRouter erroring/cooling down on the same bad
// request). Strip lone surrogates once, here, so no caller of /api/chat can
// take down every provider with a single bad character.
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
function stripLoneSurrogates(str) {
  if (typeof str !== 'string' || !str) return str;
  return str.replace(LONE_SURROGATE_RE, '');
}
function sanitizeContent(content) {
  if (typeof content === 'string') return stripLoneSurrogates(content);
  if (Array.isArray(content)) {
    return content.map(block =>
      block && typeof block.text === 'string' ? { ...block, text: stripLoneSurrogates(block.text) } : block
    );
  }
  return content;
}

// ── Main handler ───────────────────────────────────────────────────────────────

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    return res.status(200).json({
      message:   'Chat API is working (multi-provider fallback enabled)',
      providers: [
        'groq/llama-3.3-70b (primary free)',
        'gemini/2.0-flash (free fallback)',
        'cloudflare/gpt-oss-120b + gemma-4-26b (free fallbacks)',
        'mistral/small (free fallback)',
        'anthropic/haiku (final paid fallback + most coding tasks)',
        'anthropic/sonnet-5.5 (Create Game + Website Builder coding tasks)',
      ],
      method:    'GET',
      timestamp: new Date().toISOString(),
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Content-Type', 'application/json');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Signed-in users only — otherwise anyone who finds this URL can spend
  // our AI credits. The browser sends the token (src/lib/apiAuthFetch.ts).
  const caller = await requireUser(req, res);
  if (!caller) return;

  // Hoisted out of the try block so the catch handler below can still
  // attribute a failed request to a user/page when it logs the triage event.
  let userId = null;
  let page = '';
  let taskType = null;

  try {
    const {
      messages: rawMessages,
      system:   rawSystem,
      max_tokens      = 1000,
      temperature     = 0.7,
      page:            pageArg      = '',
      playgroundModel = null,
      taskType:        taskTypeArg  = null,
      userId:          userIdArg    = null,
      city            = null,
      stream          = false,
    } = req.body || {};
    page = pageArg;
    taskType = taskTypeArg;
    userId = userIdArg;

    if (!rawMessages || !Array.isArray(rawMessages)) {
      res.setHeader('Content-Type', 'application/json');
      return res.status(400).json({ error: 'Messages array is required' });
    }

    if (rawMessages.length === 0) {
      res.setHeader('Content-Type', 'application/json');
      return res.status(400).json({ error: 'Messages array must contain at least one message' });
    }

    const invalidMsg = rawMessages.find(m => !m || typeof m.role !== 'string' || (typeof m.content !== 'string' && !Array.isArray(m.content)));
    if (invalidMsg) {
      console.error('[chat.js] Invalid message payload detected:', JSON.stringify(invalidMsg));
      res.setHeader('Content-Type', 'application/json');
      return res.status(400).json({ error: 'Each message must have a string `role` and a `content` string or array' });
    }

    // Strip any lone surrogates before this content reaches provider request
    // bodies — see sanitizeContent/stripLoneSurrogates above.
    // Blank messages (an earlier empty AI reply saved into a long history) make Mistral and
    // Anthropic reject the whole request, so drop them before anything is sent.
    let messages   = rawMessages
      .map(m => ({ ...m, content: sanitizeContent(m.content) }))
      .filter(m => (typeof m.content === 'string' ? m.content.trim() !== '' : !Array.isArray(m.content) || m.content.length > 0));
    const system   = (usesCommunityValues(page) ? appendFacilitatorFloor : appendSafetyFloor)(stripLoneSurrogates(rawSystem));

    // Fire-and-forget: classify the latest (pre-scrub) user message and
    // email the student's community leader(s) if it's flagged. Never
    // awaited — must not add latency to, or ever block, the actual response.
    // Ordering invariant, deliberate not accidental (see piiScrubbing.js's
    // module doc comment): moderate the RAW message before it's scrubbed.
    // A harm_to_others or self_harm flag needs to reach the community
    // leader with the actual words the student wrote, not "[name removed]".
    checkAndEscalate({
      messages, userId, page,
      supabaseUrl: TRIAGE_SUPABASE_URL, supabaseKey: TRIAGE_SUPABASE_KEY, resendKey: TRIAGE_RESEND_KEY,
      logEvent,
    });

    // Blocking privacy gate — unlike the moderation check above, this MUST
    // be awaited: the scrubbed messages, not the raw ones, are what every
    // downstream model call below actually sends. See piiScrubbing.js for
    // why every user message is re-scrubbed on every request rather than
    // just the newest one, and for what 'tier' changes.
    const scrubTier = COMMUNITY_HELPER_PAGES.has(page) ? 'community_helper' : 'strict';
    const firstName = await fetchFirstName(userId, TRIAGE_SUPABASE_URL, TRIAGE_SUPABASE_KEY);
    messages = await scrubMessagesPII(messages, firstName, scrubTier, (evt) => logEvent({ function_name: 'chat', user_id: userId, ...evt }));

    // Pick up any model_config changes (cached 5 min; falls back to defaults on failure)
    await refreshModels();

    let { provider, model } = resolveRoute(page, playgroundModel, taskType);

    // Under-13 tier: young learners never go through the free-tier chain (vendors we have not
    // vetted) — Anthropic only. Uses the signed-in user, not the userId in the request body.
    if (provider === 'groq' && await fetchCallerIsYoung(caller.id)) {
      ({ provider, model } = { provider: 'anthropic', model: MODELS.anthropic_haiku });
    }

    console.log(`[chat.js] page="${page}" taskType="${taskType}" stream=${stream} → provider=${provider} model=${model}`);

    // ── Streaming path (AIPlaygroundPage opts in) ──────────────────────────────
    if (stream && provider === 'anthropic') {
      if (!process.env.ANTHROPIC_API_KEY) {
        res.setHeader('Content-Type', 'application/json');
        return res.status(400).json({ error: 'Anthropic API key not configured' });
      }
      const usage = await callAnthropicStreaming(model, messages, system, max_tokens, temperature, res, page);
      logCost({
        page, provider: 'anthropic', model,
        inputTokens:       usage.inputTokens,
        outputTokens:      usage.outputTokens,
        cacheHitTokens:    usage.cacheHitTokens,
        cacheWriteTokens:  usage.cacheWriteTokens,
        userId, city, taskType,
      });
      return;
    }

    // ── Non-streaming path ─────────────────────────────────────────────────────
    res.setHeader('Content-Type', 'application/json');

    // FREE-TIER-ROUTED → use full fallback chain
    if (provider === 'groq') {
      const { result, actualProvider, actualModel, wasFallback } =
        await callWithFallbackChain(messages, system, max_tokens, temperature, page);

      logCost({
        page,
        provider:          actualProvider,
        model:             actualModel,
        inputTokens:       result.usage?.prompt_tokens               ?? 0,
        outputTokens:      result.usage?.completion_tokens           ?? 0,
        cacheHitTokens:    result.usage?.cache_read_input_tokens     ?? 0,
        cacheWriteTokens:  result.usage?.cache_creation_input_tokens ?? 0,
        userId, city, taskType,
      });

      if (wasFallback) {
        console.log(`[chat.js] 📋 Fallback used: ${actualProvider}/${actualModel} for page="${page}"`);
      }

      return res.status(200).json(result);
    }

    // ANTHROPIC-ROUTED (Sonnet for coding, Haiku for default/playground)
    if (!process.env.ANTHROPIC_API_KEY) {
      res.setHeader('Content-Type', 'application/json');
      return res.status(400).json({ error: 'Anthropic API key not configured' });
    }

    const result = await callAnthropicWithRetry(model, messages, system, max_tokens, temperature, page);
    logCost({
      page, provider: 'anthropic', model,
      inputTokens:       result.usage?.prompt_tokens     ?? 0,
      outputTokens:      result.usage?.completion_tokens ?? 0,
      cacheHitTokens:    result.usage?.cache_read_input_tokens    ?? 0,
      cacheWriteTokens:  result.usage?.cache_creation_input_tokens ?? 0,
      userId, city, taskType,
    });
    return res.status(200).json(result);

  } catch (error) {
    console.error('[chat.js] Error:', error);
    console.error('[chat.js] Error stack:', error?.stack);
    try { console.error('[chat.js] Error (stringified):', JSON.stringify(error)); } catch (e) { /* ignore */ }

    // Log to system_events and send triage alert email
    logEvent({
      function_name: 'chat.js',
      event_type:    error.status === 429 ? 'rate_limit'
                   : error.status === 401 ? 'auth_error'
                   : error.status === 503 ? 'all_providers_failed'
                   : 'unhandled_exception',
      severity:      error.status >= 500 || !error.status ? 'error' : 'warning',
      payload: {
        message:         error.message,
        status:          error.status || 500,
        type:            error.constructor?.name,
        provider_errors: error.provider_errors || undefined,
        page:            page || undefined,
        taskType:        taskType || undefined,
      },
      user_id: userId || undefined,
    });

    const status = error.status || 500;
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json');
      return res.status(status).json({
        error:           `Server error: ${error.message}`,
        anthropic_error: error.anthropic_error,
        groq_error:      error.groq_error,
        type:            error.constructor?.name,
        stack:           process.env.NODE_ENV === 'development' ? error.stack : undefined,
      });
    }
    res.end();
  }
}