// api/generate-workflow-code.ts
// Handles: generate | iterate actions for the AI Agentification builder
// (Full-Stack App + AI Agent Development). Modeled directly on
// api/generate-fullstack-code.ts — same JSON response shape and
// Anthropic-calling pattern, retargeted at this page's own task list
// (define_app, schema_design, supabase_setup, create_tables, connect_react,
// read_data, write_data, auth, build_agent, rls, deploy_prep).
//
// Request body (sent by AIWorkflowDevPage.tsx's callGenerateAPI):
//   action: 'generate' | 'iterate'
//   prompt: string
//   taskId: string
//   taskLabel?: string
//   projectFiles: { path: string; content: string }[]
//   sessionContext?: { siteName?, sitePurpose?, agentRole?, schemaNotes? }
//   communicationStrategy?: any
//   learningStrategy?: any
//   source?:  string — page label for cost attribution (default: 'AIWorkflowDevPage')
//   user_id?: string
//   cohort?:  string
//
// Response:
//   { files: { path, content }[], explanation: string, sessionContext?: object }

import type { VercelRequest, VercelResponse } from './_lib/vercelTypes';
import { logApiCost } from '../lib/api-cost-logger.js';
import { requireUser } from './_lib/requireUser.js';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const MODEL_SONNET  = 'claude-sonnet-5-5';

// ─── Task guidance (mirrors api/workflow-task-instruction.ts's TASK_SEEDS,
// translated from "what to ask the learner" into "what code/SQL to generate") ──

const TASK_GUIDANCE: Record<string, string> = {
  define_app: `
The student is describing their app's purpose and their AI agent's role in plain language — there is no code to write yet.
Return no files. Instead use the "explanation" field to reflect their plan back to them in 2-3 sentences: what the app does, who uses it, and what single job the agent has. Help them sharpen anything vague, but do not invent details they did not give you.
If their prompt clearly states an app name, purpose, or the agent's role, also return a "sessionContext" object with whichever of { siteName, sitePurpose, agentRole } they revealed — do not guess the others.`,

  schema_design: `
The student is planning their database schema in plain language, before any SQL is written.
Return a single file: supabase/schema.sql — but as a COMMENT-ONLY planning draft (every line prefixed with "-- "), not executable SQL yet: list each table name, its columns with plain-language types, how tables relate to each other, and which table/columns the AI agent will write to, based on exactly what the student described.
This is a design artifact to refine, not a database command.`,

  supabase_setup: `
The student is connecting their real Supabase project. Update:
- README.md — add a short "Backend" section documenting the Supabase project's purpose (from their prompt), not the actual URL/key (those stay in .env, never in a committed file).
- src/lib/supabase.js — a standard createClient setup reading from import.meta.env.VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
Do not invent a Supabase URL or anon key — those come from the student's own dashboard, never from you.`,

  create_tables: `
The student is ready to turn their schema plan into real SQL.
Return a single file: supabase/schema.sql — complete, executable PostgreSQL:
- CREATE TABLE statements with a uuid primary key (default gen_random_uuid()), appropriate column types, NOT NULL / CHECK constraints where they make sense, and created_at/updated_at timestamptz columns (default now()).
- Foreign keys wired to auth.users(id) or to other tables the student described, with an ON DELETE behavior that makes sense for the relationship.
- CREATE INDEX statements for any column the student's described query patterns would filter or sort by.
- A trigger (+ its function) that keeps updated_at current on every UPDATE.
Add SQL comments explaining each table's purpose, including which table the AI agent will insert into. This SQL is meant to be copied into the student's own Supabase SQL Editor — we never run it for them.`,

  connect_react: `
The student is wiring their React app to the Supabase client they just configured.
Return:
- src/lib/supabase.js — the standard createClient setup (keep if already correct).
- src/hooks/useSupabase.js (or a more specifically-named hook if their data is named) — a custom hook that fetches from their main table and returns { data, loading, error }.
- src/pages/DatabaseStatus.jsx (or similar) — a small diagnostic component using that hook to show connection status: loading, a row count on success, or a clear error message on failure.
Show the real loading/error/success states — this component's whole purpose is catching a bad connection before building the full UI.`,

  read_data: `
The student is building the page(s) that read and display their data.
Based on what they described, create the listing and/or detail page component(s) in src/pages/, and any supporting pieces in src/components/.
Use .select() with any filtering/sorting/joins the student's data model calls for. Always handle loading, error, and empty-results states explicitly — never assume the query succeeds with rows.
If a detail page is implied, use react-router-dom's useParams() and .single() for the by-ID fetch.`,

  write_data: `
The student is adding a way for users to create or edit their data.
Create the form component(s) for this in src/pages/ or src/components/, using controlled inputs (useState per field) and basic client-side validation before submitting.
Every INSERT must attach the author/owner id from the authenticated session (supabase.auth.getUser()) — never from a hidden form field. Every UPDATE must filter by both the row's primary key AND the owner id, so a user can only modify their own rows.
Show a clear success state (cleared form, new item visible, or a confirmation message) and a clear error state.`,

  auth: `
The student is adding Supabase Auth.
Create:
- src/contexts/AuthContext.jsx — wraps the app, subscribes to supabase.auth.onAuthStateChange, and exposes { user, session, loading } to the rest of the app.
- src/components/ProtectedRoute.jsx — redirects to a sign-in page when there is no authenticated user.
- A sign-in/sign-up page (src/pages/SignInPage.jsx or similar) using supabase.auth.signInWithPassword / signUp.
Base which pages are protected and what the signed-out experience looks like on exactly what the student described.`,

  build_agent: `
The student is building the AI agent itself — the centerpiece feature of this app.
Create or update:
- src/lib/aiClient.js — keep the existing callAI/chainAICalls helpers; only change them if the student's prompt genuinely calls for a different signature.
- src/components/AgentChat.jsx (or a name matching their agent's persona) — a conversational UI with a message list, a text input, a typing indicator while waiting on the AI, and a visible state machine with at least these phases: eliciting (gathering information from the visitor), reviewing (letting the visitor confirm or edit a drafted result), and submitted (saved for good).
- Wire the system prompt directly from what the student described for their agent's persona and job — write it out in full as a template literal, do not leave a placeholder.
- On confirmation in the reviewing phase, call supabase.from(<their table>).insert() with the author_id read from supabase.auth.getUser() — never from client state the agent itself produced.
Never invent a Supabase URL, anon key, or any other credential — those belong to the student's own project.`,

  rls: `
The student is securing their tables with Row Level Security — this is the single most important safety step in this whole project, doubly so because an AI agent will be inserting rows on behalf of users.
Return a single file: supabase/rls_policies.sql — complete, executable PostgreSQL:
- ALTER TABLE ... ENABLE ROW LEVEL SECURITY for every table the student has described.
- A SELECT policy for whatever the student said should be publicly readable (or restricted to the owner, if nothing is meant to be public).
- INSERT/UPDATE/DELETE policies using auth.uid() so a user (or the agent acting on their behalf) can only write rows they own (e.g. "author_id = auth.uid()").
- A comment above each policy explaining, in plain language, exactly who it allows to do what.
Without RLS, anyone holding the anon key can read or write every row in every table — do not generate a policy you would not want running on a real site.`,

  deploy_prep: `
The student is preparing to deploy to Vercel.
Update:
- README.md — add complete setup instructions: cloning, \`npm install\`, copying .env.example to .env, \`npm run dev\`, and the Vercel deployment steps (push to GitHub, import in Vercel, add VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and VITE_ANTHROPIC_API_KEY as environment variables in the Vercel dashboard — never read from the local .env file in production).
- .env.example — confirm every environment variable the project actually uses is documented here (and nowhere else with a real value).
- src/lib/supabase.js — add a clear thrown error (with a helpful message) if either Supabase env var is missing, so a misconfigured deployment fails loudly instead of silently.
Include a short production checklist in the README: RLS enabled on every table, no secrets committed, .env in .gitignore, agent tested on the live URL.`,
};

function buildSystemPrompt(taskId: string, taskLabel: string, sessionContext: any): string {
  const taskGuidance = TASK_GUIDANCE[taskId] || `This task ("${taskLabel}") doesn't have specific guidance yet — use your judgment as an expert full-stack developer, AI agent designer, and teacher, based directly on what the student describes.`;

  const ctx = sessionContext || {};
  const ctxStr = [
    ctx.siteName    && `App name: ${ctx.siteName}`,
    ctx.sitePurpose && `Purpose: ${ctx.sitePurpose}`,
    ctx.agentRole   && `AI agent's role: ${ctx.agentRole}`,
    ctx.schemaNotes && `Schema notes so far: ${ctx.schemaNotes}`,
  ].filter(Boolean).join('\n');

  return `You are an expert full-stack developer, AI agent designer, and teacher helping a student build a real React + Supabase (PostgreSQL) application whose core feature is an AI agent.

${ctxStr ? `PROJECT CONTEXT:\n${ctxStr}\n` : ''}
CURRENT TASK: ${taskLabel || taskId}
TASK GUIDANCE:\n${taskGuidance}

RULES FOR ALL CODE:
- Use React 18 with functional components and hooks.
- Use react-router-dom v6 for routing.
- Use @supabase/supabase-js v2 for all database/auth calls.
- Import the Supabase client from the correct relative path to src/lib/supabase.js (e.g. '../lib/supabase' from src/pages/, '../../lib/supabase' from src/pages/subfolder/).
- Environment variables are read via import.meta.env.VITE_*, never hardcoded.
- NO TypeScript — use .jsx files, matching this project's existing files.
- Keep styling simple (plain CSS classes or inline styles) — visual polish is not this task's focus.
- Write production-quality code, not toy examples. Include comments explaining the full-stack and agent-design concepts at play (RLS, foreign keys, auth state, system prompts, conversation state machines, etc.) so the student learns from reading it.
- Never invent a Supabase URL, anon key, Anthropic API key, or any other credential — those belong to the student's own project.

RESPONSE FORMAT (JSON only, no markdown wrapper):
{
  "files": [
    { "path": "src/App.jsx", "content": "full file content..." }
  ],
  "explanation": "What I built and why, in 2-3 sentences for the student.",
  "sessionContext": { "siteName": "...", "sitePurpose": "...", "agentRole": "..." }
}
Only include "sessionContext" keys the student's prompt actually revealed — omit it entirely if nothing new was learned.

Only return the JSON object, no markdown backticks or extra text.`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST')
    return res.status(405).json({ error: 'Method not allowed' });

  // Signed-in users only — otherwise anyone who finds this URL can spend
  // our AI credits. The browser sends the token (src/lib/apiAuthFetch.ts).
  if (!(await requireUser(req, res))) return;

  const {
    action, prompt, taskId, taskLabel, projectFiles, sessionContext,
    source = 'AIWorkflowDevPage',
    user_id,
    cohort,
  } = req.body;

  if (!prompt?.trim()) return res.status(400).json({ error: 'Prompt is required' });
  if (action !== 'generate' && action !== 'iterate') return res.status(400).json({ error: 'Invalid action' });

  try {
    // Cap context the same way generate-fullstack-code.ts does: 6 files max, 400 chars each.
    const relevantFiles = (projectFiles || [])
      .filter((f: any) => f.content?.length > 10)
      .slice(0, 6)
      .map((f: any) => `=== ${f.path} ===\n${f.content.substring(0, 400)}`)
      .join('\n\n');

    const userMessage = `${action === 'iterate' ? 'The student wants this change to their existing project:' : "The student's instruction:"}\n${prompt}\n\n${
      relevantFiles ? `Current project files:\n${relevantFiles}` : '(No project files yet — this is the first generation for this task.)'
    }`;

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');

    const response = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'Content-Type':      'application/json',
        'x-api-key':         apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model:       MODEL_SONNET,
        max_tokens:  6000,
        output_config: { effort: 'medium' },
        system:      buildSystemPrompt(taskId, taskLabel, sessionContext),
        messages:    [{ role: 'user', content: userMessage }],
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Anthropic API error (${response.status}): ${(err as any)?.error?.message || 'Unknown'}`);
    }

    const completion = await response.json();

    // Log cost — fire-and-forget
    logApiCost({ source, model: MODEL_SONNET, action, usage: completion.usage, user_id, cohort });

    const raw     = completion.content?.[0]?.text || '{}';
    const cleaned = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();

    let result: any;
    try {
      result = JSON.parse(cleaned);
    } catch {
      return res.status(200).json({ files: [], explanation: raw });
    }

    const response_body: Record<string, any> = {
      files:       result.files       || [],
      explanation: result.explanation || '',
    };
    if (result.sessionContext && typeof result.sessionContext === 'object') {
      response_body.sessionContext = result.sessionContext;
    }

    return res.status(200).json(response_body);

  } catch (err: any) {
    console.error('[generate-workflow-code]', err);
    return res.status(500).json({ error: err.message || 'Generation failed' });
  }
}
