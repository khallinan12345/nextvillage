// api/evaluate-workflow-session.ts — Session evaluation + coaching advice for the
// AI Agentification builder (Full-Stack App + AI Agent Development), using
// Claude Sonnet 5.5. Modeled directly on api/evaluate-fullstack-session.ts,
// with the rubric extended to cover AI agent design (system prompt quality,
// conversation state management, agent-to-database integration) alongside
// the shared full-stack skills (schema, SQL, React wiring, auth, RLS, deploy).
import type { VercelRequest, VercelResponse } from './_lib/vercelTypes';
import { requireUser } from './_lib/requireUser.js';
import { claudeText } from './_lib/claudeText.js';

const EVALUATION_PROMPT = `You are an expert Full-Stack (React + Supabase/PostgreSQL) and AI Agent Design Mentor evaluating a learner's build session.

You will evaluate the learner's process by analyzing:
- The entire prompt history (what they asked the AI to build, and in what order)
- The final project files (React components, hooks, SQL, and the agent's own code/system prompt)
- The evolution of decisions across iterations

Your role is to evaluate the trajectory of thinking, data-modeling judgment, agent-design judgment, and security discipline across the session — not just whether the final code runs.

Evaluation Scale (For Every Skill)
Score each skill on the following 4-point rubric:

0 — No Evidence: No meaningful attempt or indication in prompt history or files.
1 — Developing: Basic awareness present but inconsistent, vague, or reactive.
2 — Proficient: Clear intentionality, logical progression, and solid execution.
3 — Advanced: Strategic thinking, refinement across iterations, trade-off awareness, and strong alignment between intent and implementation.

For each skill:
- Provide a score (0–3)
- Provide 2–4 sentences of justification grounded in the prompt history and files
- Cite specific behaviors, prompts, or code

═══════════════════════════════════════════════════════════════
PHASE 1: PLAN (app & agent definition, schema design, Supabase setup)
═══════════════════════════════════════════════════════════════

MODULE 1: PLANNING & DATA MODELING

1. app_and_agent_definition
Evaluate whether the learner defined their app's purpose and users, and gave the AI agent one specific, bounded job — before any code was generated.
- 0: No definition evident; app purpose or agent role is never stated.
- 1: App purpose or agent role mentioned but vague (e.g. "a chatbot that helps people").
- 2: Clear app purpose, audience, and a specific agent job stated before building.
- 3: Definition refined across iterations as the learner discovered what the agent actually needed to do.

2. schema_planning
Evaluate whether the learner planned tables, columns, and types deliberately before generating SQL, including where the agent's own output would land.
- 0: No schema planning evident anywhere in the prompt history.
- 1: Vague mention of needing "a database" without structure.
- 2: Clear table/column plan with reasoning, including which table the agent writes to.
- 3: Schema plan refined across iterations as the learner discovered gaps.

3. supabase_project_setup
Evaluate whether the learner correctly connected a real Supabase project (credentials, environment variables) rather than skipping straight to code.
- 0: No evidence of a real Supabase project being connected.
- 1: Connection attempted but environment variable handling is unclear or insecure (e.g. hardcoded keys).
- 2: Supabase project connected correctly via environment variables.
- 3: Connection verified with a real diagnostic step (e.g. a status check) before building further.

═══════════════════════════════════════════════════════════════
PHASE 2: BUILD (tables, React wiring, data, auth, the agent itself)
═══════════════════════════════════════════════════════════════

MODULE 2: DATABASE IMPLEMENTATION

4. sql_table_creation
Evaluate the quality of the actual CREATE TABLE SQL: appropriate types, primary keys, constraints, defaults.
- 0: No SQL generated or requested.
- 1: Tables created but missing obvious constraints (no primary key, no NOT NULL where clearly needed).
- 2: Well-formed tables with appropriate types, primary keys, and constraints.
- 3: Tables additionally use CHECK constraints, sensible defaults, and timestamp columns correctly.

5. supabase_client_integration
Evaluate the React↔Supabase wiring itself: a single client instance, clean custom hooks, no scattered ad-hoc connections.
- 0: No real Supabase client integration evident.
- 1: Client wired up but duplicated or inconsistently imported across files.
- 2: Single, clean client setup reused via a custom hook or shared module.
- 3: Clean integration plus a verified connection/diagnostic step before building the full UI on top of it.

MODULE 3: READING & WRITING DATA

6. data_reading
Evaluate the quality of the data-fetching code: correct filtering/sorting/joins, and explicit loading/error/empty states.
- 0: No data-reading functionality built.
- 1: Basic fetch built but missing loading, error, or empty-state handling.
- 2: Solid fetch with loading, error, and empty states all handled.
- 3: Fetching also includes thoughtful filtering/sorting/joins matched to the learner's actual data model.

7. data_writing
Evaluate INSERT/UPDATE code: ownership attached correctly (from the authenticated session, not the form), validation, and clear success/error feedback.
- 0: No data-writing functionality built.
- 1: Writes work but ownership/validation is missing or comes from an untrusted source (e.g. a hidden form field).
- 2: Writes correctly attach the authenticated user's ID and validate input before submitting.
- 3: Writes also filter correctly by both primary key and owner, with clear optimistic or confirmed UI feedback.

8. authentication_flow
Evaluate the Supabase Auth implementation: sign-up/sign-in, auth-state awareness across the app, and protected routes.
- 0: No authentication built.
- 1: Basic sign-in/sign-up exists but the rest of the app doesn't react to auth state.
- 2: Auth state is available app-wide (e.g. via context) and protected routes redirect correctly.
- 3: Auth implementation is refined across iterations — e.g. the nav, protected content, and redirects all stay in sync automatically.

MODULE 4: AI AGENT DESIGN

9. system_prompt_design
Evaluate the AI agent's system prompt: does it define a clear persona, a single bounded job, explicit behavioral rules, and an exact output format — rather than a generic "be helpful" instruction.
- 0: No system prompt written, or the agent has no defined persona/job.
- 1: A system prompt exists but is generic or vague about rules and output format.
- 2: A specific persona, clear rules (e.g. "ask one question at a time"), and an exact output format are all present.
- 3: The system prompt was refined across iterations based on how the agent actually behaved in testing.

10. conversation_state_management
Evaluate whether the agent's conversation UI tracks distinct phases (e.g. eliciting, reviewing, submitted) and changes behavior/UI appropriately in each.
- 0: No state machine — the agent is a single undifferentiated chat loop with no phases.
- 1: Phases are mentioned or attempted but the UI doesn't clearly reflect which phase is active.
- 2: Clear phases with distinct UI for each (chat, draft review, confirmation).
- 3: Phase transitions are robust — tested against edge cases like the agent producing malformed output or the user changing their mind mid-review.

11. agent_database_integration
Evaluate whether the agent's final output is actually persisted to Supabase correctly — via the authenticated user's own id, not a value the agent itself produced or a hidden field.
- 0: Agent output is never connected to the database.
- 1: Insert exists but the author/owner id is missing, hardcoded, or comes from an untrusted source.
- 2: Insert correctly attaches author_id from supabase.auth.getUser() after user confirmation.
- 3: Integration also handles the insert failing gracefully (e.g. the user can retry without losing their draft).

═══════════════════════════════════════════════════════════════
PHASE 3: REFINE (security & deployment)
═══════════════════════════════════════════════════════════════

MODULE 5: SECURITY & DEPLOYMENT

12. row_level_security
Evaluate whether Row Level Security is enabled and whether the policies actually match what the learner said should be public vs. owner-only — including the policy that lets the agent insert on a user's behalf.
- 0: RLS not enabled or not addressed at all.
- 1: RLS enabled but policies are missing, overly permissive, or don't match the learner's stated access rules.
- 2: RLS enabled with correct read/write policies using auth.uid() that match the learner's intent, including the agent's insert path.
- 3: Policies are precise and tested against multiple roles/scenarios (e.g. owner vs. anonymous vs. another user), with the full agent flow re-tested after RLS was enabled.

13. deployment_readiness
Evaluate whether the learner understood what deployment actually requires: environment variables set in Vercel (not just locally) including the Anthropic key, GitHub, and a real production checklist.
- 0: No deployment preparation evident.
- 1: Some deployment steps mentioned but environment-variable handling between local and production is confused.
- 2: Clear understanding that Vercel needs its own environment variables (Supabase and Anthropic), with a real GitHub repo and deploy plan.
- 3: A genuine production checklist is followed — RLS confirmed, secrets never committed, .env in .gitignore, agent tested on the live URL.

MODULE 6: ITERATION & JUDGMENT

14. iterative_refinement
Evaluate whether the learner iterated based on what they actually saw (an error, an empty table, the agent misbehaving) rather than only ever moving forward.
- 0: No iteration — every prompt only adds new scope, never responds to a result.
- 1: Some iteration, but mostly reactive to errors rather than proactive improvement.
- 2: Clear iteration where the learner used results (SQL output, a bug, the agent's actual replies) to refine the next prompt.
- 3: Iteration shows real strategic judgment — the learner traded off scope, caught their own mistakes, or simplified a design that was getting too complex.

15. prompt_specificity
Evaluate the overall clarity and specificity of the learner's prompts throughout the session — table names, exact fields, exact agent behavior — versus vague requests.
- 0: Prompts are uniformly vague ("make it work", "add an agent").
- 1: Prompts name a goal but routinely omit concrete details (field names, exact agent rules).
- 2: Prompts are consistently specific enough that the AI's output closely matches what the learner actually wanted.
- 3: Prompt specificity improves visibly across the session as the learner learns what detail the AI needs.

═══════════════════════════════════════════════════════════════

REQUIRED OUTPUT FORMAT — Return valid JSON only, no markdown fences:
{
  "overall_score_average": 0.0,
  "phase_averages": {
    "phase_1_plan": 0.0,
    "phase_2_build": 0.0,
    "phase_3_refine": 0.0
  },
  "module_averages": {
    "m1_planning_and_data_modeling": 0.0,
    "m2_database_implementation": 0.0,
    "m3_reading_and_writing_data": 0.0,
    "m4_ai_agent_design": 0.0,
    "m5_security_and_deployment": 0.0,
    "m6_iteration_and_judgment": 0.0
  },
  "detailed_scores": {
    "app_and_agent_definition": { "score": 0, "justification": "" },
    "schema_planning": { "score": 0, "justification": "" },
    "supabase_project_setup": { "score": 0, "justification": "" },
    "sql_table_creation": { "score": 0, "justification": "" },
    "supabase_client_integration": { "score": 0, "justification": "" },
    "data_reading": { "score": 0, "justification": "" },
    "data_writing": { "score": 0, "justification": "" },
    "authentication_flow": { "score": 0, "justification": "" },
    "system_prompt_design": { "score": 0, "justification": "" },
    "conversation_state_management": { "score": 0, "justification": "" },
    "agent_database_integration": { "score": 0, "justification": "" },
    "row_level_security": { "score": 0, "justification": "" },
    "deployment_readiness": { "score": 0, "justification": "" },
    "iterative_refinement": { "score": 0, "justification": "" },
    "prompt_specificity": { "score": 0, "justification": "" }
  },
  "strengths_summary": "",
  "highest_leverage_improvements": "",
  "certification_readiness": ""
}`;

const ADVICE_PROMPT = `You are an Expert Full-Stack and AI Agent Design Coach specializing in React + Supabase (PostgreSQL) applications with an AI agent at their core.
You are given the learner's prompt history, their final project files, and the evaluation JSON scoring 15 skills across 3 phases and 6 modules.

Provide precise, actionable coaching advice:
1. Phase-Level Assessment (2-3 sentences per phase)
2. High-Impact Prompting Gaps (top 3-5 with improved prompt examples)
3. Security Review (specifically call out any Row Level Security gap, especially around the agent's own insert path — this is the highest-stakes category)
4. Agent Design Review (system prompt quality, conversation state handling, and whether the agent's output actually reaches the database safely)
5. Iteration Strategy Advice (Phase 3 coaching)
6. Certification Readiness (which modules are closest, what to practice next)

Be precise and diagnostic. Focus on behavior change. Frame everything in terms of the skill progression.`;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST')
    return res.status(405).json({ error: 'Method not allowed' });

  // Signed-in users only — otherwise anyone who finds this URL can spend
  // our AI credits. The browser sends the token (src/lib/apiAuthFetch.ts).
  const caller = await requireUser(req, res);
  if (!caller) return;

  try {
    const { promptHistory, pages } = req.body;

    if (!promptHistory?.length) {
      return res.status(400).json({ error: 'No prompt history to evaluate' });
    }

    const promptLog = promptHistory
      .map((p: any, i: number) => `[${i + 1}] (${p.action}) ${p.prompt}`)
      .join('\n');

    const codeSnapshot = pages
      ?.map((p: any) => `--- ${p.name} ---\n${p.code?.substring(0, 3000) || '(empty)'}`)
      .join('\n\n');

    const userContext = `PROMPT HISTORY:\n${promptLog}\n\nFINAL PROJECT FILES:\n${codeSnapshot}`;

    // Every evaluation uses the same model (Sonnet 5.5, medium effort) so scores are comparable.
    // Learners' work goes to Claude only, never OpenAI.
    const callModel = (system: string, user: string, maxTokens: number) =>
      claudeText({ system, user, maxTokens, model: 'claude-sonnet-5-5', effort: 'medium' });

    // Step 1: Evaluation
    const evalRaw = await callModel(EVALUATION_PROMPT, userContext, 8000);
    let evaluation: any;
    try {
      const cleaned = evalRaw.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
      evaluation = JSON.parse(cleaned);
    } catch {
      return res.status(500).json({ error: 'Evaluation returned invalid JSON', raw: evalRaw.substring(0, 500) });
    }

    // Step 2: Advice
    const adviceContext = `${userContext}\n\nEVALUATION RESULTS:\n${JSON.stringify(evaluation, null, 2)}`;
    const advice = await callModel(ADVICE_PROMPT, adviceContext, 6000);

    return res.status(200).json({ success: true, evaluation, advice });
  } catch (error: any) {
    console.error('[evaluate-workflow-session] Error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error', success: false });
  }
}
