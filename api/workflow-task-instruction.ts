// api/workflow-task-instruction.ts
// Returns one adaptive task instruction per navigation event for the AI
// Agentification builder (Full-Stack App + AI Agent Development).
// Each instruction has 3 sequential sub-tasks, each paired with a
// "why this matters" teaching commentary shown before the question.
//
// Also handles mode: 'critique' — a lightweight, fire-and-forget check of
// the learner's own prompt against the current sub-task question, called
// right after they submit a generation. Modeled directly on
// api/fullstack-task-instruction.ts, but unlike that file this one actually
// branches on `mode` instead of ignoring it.

import type { VercelRequest, VercelResponse } from './_lib/vercelTypes';
import { requireUser } from './_lib/requireUser.js';

const ANTHROPIC_URL   = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_MODEL = 'claude-sonnet-5-5';

interface SubTaskSeed { teaching: string; question: string; }
interface TaskSeed { focus: string; steps: [SubTaskSeed, SubTaskSeed, SubTaskSeed]; }

const TASK_SEEDS: Record<string, TaskSeed> = {
  define_app: {
    focus: 'defining the app and the role its AI agent plays',
    steps: [
      {
        teaching: `Every successful app starts with a one-sentence statement of purpose. If you cannot say what your app does and who it is for in one sentence, you are not ready to build it — you will end up redesigning halfway through. Write this first and check every later decision against it.`,
        question: `What does your app do and why would someone use it? Describe it in 1-2 sentences — who it is for, what problem it solves, and what they can do with it.`,
      },
      {
        teaching: `Knowing your users shapes every design decision that follows — what pages you need, what data you store, and what your AI agent says to people. "Everyone" is not an audience. Be specific about who actually opens this app and why.`,
        question: `Who are your users? Describe your primary audience and what they are trying to accomplish when they visit your app.`,
      },
      {
        teaching: `The AI agent is not a chatbot bolted on at the end — it is a core feature you plan now, alongside the database. An agent needs a single clear job: it converses with a visitor, produces some structured output, and that output gets saved. Deciding this now means your schema (next step) is designed with the agent in mind from the start.`,
        question: `What role will your AI agent play in this app? Describe what it does, who it talks to, and what it produces that gets saved to your database.`,
      },
    ],
  },
  schema_design: {
    focus: 'designing the database schema around the app and its agent',
    steps: [
      {
        teaching: `A schema is the blueprint of your database. You design it now, right after knowing your app's purpose, because every table flows from that purpose. The most expensive mistake in full-stack development is building the wrong schema and having to migrate real data later.`,
        question: `Based on your app's purpose, what are the 2-4 main things it needs to store? List each entity — these will become your tables — and describe each one's single job.`,
      },
      {
        teaching: `Every table needs one clear purpose. Columns define what each row holds, primary keys uniquely identify rows, and foreign keys connect tables together. Getting this right before touching Supabase means you will not have to migrate your data later.`,
        question: `For your most important table, list every column with its data type. Include id (uuid), any foreign keys, required fields, and timestamps. Describe how this table connects to your other tables.`,
      },
      {
        teaching: `Your AI agent produces output that must land somewhere permanent. Design the connection between agent and database now: which table the agent writes to, which columns it fills, and how the author/owner is identified. Deciding this before you write any agent code keeps the build phase focused.`,
        question: `How does your agent's output connect to your database schema? Which table does it write to, which columns does it fill, and how is the author identified?`,
      },
    ],
  },
  supabase_setup: {
    focus: 'setting up a Supabase project and connecting it',
    steps: [
      {
        teaching: `You set up Supabase now — after defining your app and designing your schema — because you know exactly what you are building. Supabase gives you a real PostgreSQL database, authentication, and an API, without writing any server code.`,
        question: `Go to supabase.com and create a free project. Give it a name that matches your app. Once created, paste your Project URL here — it looks like https://xxxx.supabase.co.`,
      },
      {
        teaching: `The anon key is a public key — safe to use in the browser. It identifies your project and works together with Row Level Security to control what each visitor can actually access.`,
        question: `Find your anon key in Supabase Settings → API → anon public. Paste it into the Credentials panel and click Test Connection. What status does it show?`,
      },
      {
        teaching: `Environment variables keep credentials out of your source code. The .env file is never pushed to GitHub. The .env.example file documents which variables are needed without exposing their values.`,
        question: `Confirm your .env file has VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set correctly. Is your .env file listed in .gitignore?`,
      },
    ],
  },
  create_tables: {
    focus: 'creating database tables with SQL',
    steps: [
      {
        teaching: `CREATE TABLE is the SQL command that makes your schema real. UUID primary keys are better than auto-increment integers — they are globally unique and can be generated client-side. DEFAULT NOW() records the exact timestamp automatically.`,
        question: `Generate the SQL to create your main content table with all columns from your schema design — id, foreign keys, required fields, status fields, and timestamp columns with DEFAULT NOW().`,
      },
      {
        teaching: `Indexes make queries fast. Without an index on a column, fetching rows by that column means scanning every row in the table. Index the columns your app filters and sorts by most often.`,
        question: `What queries will your app run most often? Which columns should have indexes? Generate CREATE INDEX statements for those columns.`,
      },
      {
        teaching: `A trigger automatically runs a function when something happens to a table — most commonly, keeping updated_at current whenever a row changes. Written once, it works everywhere.`,
        question: `Create a trigger that automatically updates the updated_at column whenever a row is modified. Show the function definition and the trigger statement.`,
      },
    ],
  },
  connect_react: {
    focus: 'connecting React to Supabase',
    steps: [
      {
        teaching: `The Supabase client is a JavaScript object that knows how to talk to your database. You create it once in src/lib/supabase.js and import it anywhere you need database access.`,
        question: `Look at src/lib/supabase.js in the Code tab. Describe what createClient does and how you would import and use the client in a React component.`,
      },
      {
        teaching: `A custom hook encapsulates data-fetching logic. Instead of writing the same useEffect and useState pattern in every component, you write it once in a hook and call it anywhere.`,
        question: `Design a custom hook for your main data type. What state does it manage, what query does it run, and what does it return?`,
      },
      {
        teaching: `A connection test component verifies the database is reachable before you build the full UI. A failed test tells you immediately whether credentials are wrong or a table does not exist yet.`,
        question: `Build a DatabaseStatus component that tests the connection and shows how many rows are in your main table.`,
      },
    ],
  },
  read_data: {
    focus: 'reading data from Supabase with SELECT queries',
    steps: [
      {
        teaching: `Reading data from Supabase uses the select method. Real queries filter with .eq(), sort with .order(), and join related tables by naming them in the select string.`,
        question: `Build your main listing page. Fetch all active records from your primary table and display them as cards. Include loading and error states.`,
      },
      {
        teaching: `Filtering narrows results to only what the component needs. .eq() for exact matches, .ilike() for partial matches, .in() for a list of values.`,
        question: `Add at least one filter to your listing page. What does the user filter by? Describe the filter UI and what query it generates.`,
      },
      {
        teaching: `A detail page shows the full content of one record, fetched by ID from the URL. React Router's useParams() extracts the ID. .single() returns one object instead of an array.`,
        question: `Build the single record detail page. How does it get the ID from the URL, and what does the full detail view show?`,
      },
    ],
  },
  write_data: {
    focus: 'writing data to Supabase with INSERT and UPDATE',
    steps: [
      {
        teaching: `INSERT adds a new row. The user_id or author_id must come from the authenticated session — always read it from supabase.auth.getUser() and attach it to the insert, never from a hidden form field.`,
        question: `Build the submission form. What fields does it have, how does it validate, and what happens on successful submission?`,
      },
      {
        teaching: `UPDATE modifies an existing row. Always chain .update() with a .eq() filter on the primary key — without a filter, it updates every row.`,
        question: `Build the edit interface. How does a user reach their own records, and what can they change? Show the update query with the ownership check.`,
      },
      {
        teaching: `Optimistic updates improve perceived performance — update the UI immediately and roll back if the database call fails.`,
        question: `Add a status-change action. How does the optimistic update work here? What happens in the UI if the database call fails?`,
      },
    ],
  },
  auth: {
    focus: 'adding user authentication with Supabase Auth',
    steps: [
      {
        teaching: `Supabase Auth handles email/password signup, login, and session management with no server code. supabase.auth.getUser() works anywhere. onAuthStateChange fires whenever someone signs in or out.`,
        question: `Build the sign-up and sign-in forms. What fields do they have, and what happens after successful authentication?`,
      },
      {
        teaching: `Auth context makes the current user available everywhere without prop drilling. A React context wraps the entire app, listens for auth state changes, and exposes the current user to any component.`,
        question: `Build an AuthContext and ProtectedRoute component. Which pages require authentication, and which are public?`,
      },
      {
        teaching: `The navigation bar should reflect auth state without a page reload. Signed out shows Sign In; signed in shows the user and a Sign Out option.`,
        question: `Update your Navbar to show different options based on auth state. What does the signed-in navigation look like?`,
      },
    ],
  },
  build_agent: {
    focus: 'building the AI agent as a core feature',
    steps: [
      {
        teaching: `An AI agent maintains a conversation — remembering what was said across turns and changing its behaviour as the exchange unfolds. The system prompt is the agent's brain: it defines its persona, its single job, its rules, and the exact format of its output. Getting the system prompt right is the most important part of this entire step.`,
        question: `Design your agent. What is its name and persona? What is its single job? Write the system prompt — start with "You are..." and describe what it does, what it asks, how it behaves, and what format it produces its output in.`,
      },
      {
        teaching: `A conversational agent needs a state machine. Three phases work well: eliciting (gathering information), reviewing (letting the user confirm or edit a draft), and submitted (saved for good). Each phase changes what the UI shows.`,
        question: `Build the conversation UI. Show chat bubbles, a typing indicator, and a state machine that moves through your agent's phases. Describe what each phase looks like on screen.`,
      },
      {
        teaching: `The agent's output needs to go somewhere permanent. After the user confirms the draft, your app calls supabase.from(your_table).insert() with the correct author_id from the authenticated session. The agent is the front door — the database is the permanent home.`,
        question: `Connect your agent to Supabase. When the user confirms the output, insert it with the author_id from the authenticated user. Show a confirmation and clear the conversation.`,
      },
    ],
  },
  rls: {
    focus: 'securing the database with Row Level Security',
    steps: [
      {
        teaching: `Row Level Security is the single most important security step in this project. Without RLS, anyone holding your anon key can read or write every row in every table. Enable RLS on every table. Default deny, explicit allow.`,
        question: `Enable RLS on all your tables and write the first policy — the one that allows the right users to read your public content.`,
      },
      {
        teaching: `Write policies control INSERT, UPDATE, and DELETE. auth.uid() returns the current user's ID. A policy using auth.uid() = user_id means each user can only touch rows they created.`,
        question: `Write the INSERT, UPDATE, and DELETE policies for your main table using auth.uid() checks. Test them — confirm another user cannot access your data.`,
      },
      {
        teaching: `Your AI agent inserts rows on behalf of authenticated users, so the INSERT policy must allow this. Test the full agent flow — eliciting through submission — after enabling RLS, not before.`,
        question: `Test your complete agent flow with RLS enabled. Does the agent's insert succeed? If it fails, what does the error say, and how do you fix the policy?`,
      },
    ],
  },
  deploy_prep: {
    focus: 'deploying the app to Vercel',
    steps: [
      {
        teaching: `Deploying a Vite + React + Supabase app to Vercel takes under five minutes. Push to GitHub first, then import the repository in Vercel and add your environment variables in the Vercel dashboard — not your local .env file.`,
        question: `Walk through the deployment steps. What environment variables does Vercel need? Where do you set them? What is the live URL of your deployed app?`,
      },
      {
        teaching: `Supabase needs to know which URLs are allowed to make requests. After deployment, add your Vercel URL to Supabase's allowed redirect URLs and CORS origins.`,
        question: `Update your Supabase settings for production. What did you add to Authentication → URL Configuration and Settings → API → CORS?`,
      },
      {
        teaching: `A production checklist prevents the most common deployment mistakes — RLS enabled, no sensitive keys in source code, .env in .gitignore, user-friendly error messages, every protected route redirects, and the agent tested on the live URL.`,
        question: `Walk through the production readiness checklist. Confirm RLS, environment variables, error handling, protected routes, and test your agent on the live deployed URL.`,
      },
    ],
  },
};

function buildFallback(taskId: string, taskLabel: string, seeds?: TaskSeed) {
  return {
    headline:        taskLabel,
    context:         `Let's work on ${(taskLabel || taskId).toLowerCase()} for your app and its AI agent.`,
    subTasks:        seeds ? seeds.steps.map(s => s.question)  : ['Describe your goal clearly.', 'Add specific details.', 'Review and iterate.'],
    subTaskTeaching: seeds ? seeds.steps.map(s => s.teaching)  : [
      'This step is foundational to building your app and its agent.',
      'Understanding this helps every future decision you make.',
      'This is how experienced developers approach this stage.',
    ],
    examplePrompt: seeds ? seeds.steps[0].question : `Help me with: ${taskLabel}`,
  };
}

async function handleInstruction(req: VercelRequest, res: VercelResponse) {
  const {
    taskId, taskLabel, phase, projectFiles, sessionContext,
    completedTasks, communicationStrategy, learningStrategy,
  } = req.body;

  const ctx: any            = sessionContext || {};
  const files: any[]        = projectFiles   || [];
  const completed: string[] = completedTasks || [];
  const seeds               = TASK_SEEDS[taskId];

  const commStr  = communicationStrategy ? JSON.stringify(communicationStrategy) : null;
  const learnStr = learningStrategy      ? JSON.stringify(learningStrategy)      : null;
  const personalitySection = (commStr || learnStr)
    ? '\n\nLEARNER PERSONALITY PROFILE:\n'
      + (commStr  ? `Communication strategy: ${commStr}\n` : '')
      + (learnStr ? `Learning strategy: ${learnStr}\n`     : '')
      + 'Adapt vocabulary, analogies, and sentence length to match. Teaching commentary especially should feel personally pitched.\n'
    : '';

  const appContext = [
    ctx.siteName    && `App name: "${ctx.siteName}"`,
    ctx.sitePurpose && `Purpose: ${ctx.sitePurpose}`,
    ctx.agentRole   && `AI agent's role: ${ctx.agentRole}`,
  ].filter(Boolean).join('\n');

  const fileList = files
    .filter((f: any) => (f.content || f.preview || '').length > 20)
    .slice(0, 10)
    .map((f: any) => {
      const preview = (f.preview || f.content || '').substring(0, 150).replace(/\n/g, ' ');
      return `- ${f.path}: ${preview}...`;
    })
    .join('\n');

  const seedText = seeds
    ? seeds.steps.map((s, i) => `Step ${i + 1}:\n  Teaching: ${s.teaching}\n  Question: ${s.question}`).join('\n\n')
    : '';

  const system = `You are an expert full-stack educator teaching React + Supabase (PostgreSQL) plus AI agent design to first-generation digital learners.

Your goal: make database and agent-design concepts concrete, not abstract. Always connect the concept to something real in their app — their agent's persona, their schema, their submission flow.${personalitySection}

THE IRON RULE — TEACHING AND QUESTION MUST BE DIRECTLY COUPLED:
Each subTaskTeaching introduces a specific concept.
The subTask question for that step MUST ask the learner to apply that exact concept to THEIR app.
Never write a generic question after a specific teaching.
Before finalising output, read each pair: does subTasks[i] ask the learner to apply exactly what subTaskTeaching[i] just taught? If not — rewrite.

Each subTaskTeaching should:
- Name the professional concept clearly
- Explain why it matters in 2-4 sentences
- Connect to their specific app and agent whenever possible

${appContext ? `APP AND AGENT CONTEXT (personalise everything using this):\n${appContext}` : ''}
${fileList ? `\nCurrent project files:\n${fileList}` : ''}
Completed tasks: ${completed.length > 0 ? completed.join(', ') : 'none yet'}

Return JSON only — no markdown fences, no extra text:
{
  "headline": "Action verb + specific outcome (max 7 words)",
  "context": "One sentence: what this task builds toward, referencing their app.",
  "subTaskTeaching": ["teaching 1", "teaching 2", "teaching 3"],
  "subTasks": ["question 1 — directly applies teaching 1", "question 2 — directly applies teaching 2", "question 3 — directly applies teaching 3"],
  "examplePrompt": "A complete example of what a learner might type for step 1 — 2-3 sentences, specific to their app."
}`;

  const user = `Task: "${taskLabel}" (ID: ${taskId}, Phase ${phase})

${seedText ? `Seed content to adapt and personalise:\n\n${seedText}` : ''}

Write the full instruction with teaching commentary for all 3 steps. Make it specific to their app and agent.`;

  try {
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
        model:         ANTHROPIC_MODEL,
        max_tokens:    1200,
        output_config: { effort: 'low' },
        system,
        messages: [{ role: 'user', content: user }],
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Anthropic API error (${response.status}): ${(err as any)?.error?.message || 'Unknown'}`);
    }

    const completion = await response.json();
    const raw     = completion.content?.[0]?.text || '{}';
    const cleaned = raw.replace(/^```(?:json)?\n?/m, '').replace(/\n?```$/m, '').trim();

    let result: any;
    try {
      result = JSON.parse(cleaned);
    } catch {
      return res.status(200).json(buildFallback(taskId, taskLabel, seeds));
    }

    if (!Array.isArray(result.subTaskTeaching) || result.subTaskTeaching.length < 3) {
      result.subTaskTeaching = seeds
        ? seeds.steps.map(s => s.teaching)
        : Array(3).fill('This step is important to building your app and its agent.');
    }

    return res.status(200).json({
      headline:        result.headline      || taskLabel,
      context:         result.context       || '',
      subTasks:        result.subTasks      || [],
      subTaskTeaching: result.subTaskTeaching,
      examplePrompt:   result.examplePrompt || '',
    });

  } catch (err: any) {
    console.error('[workflow-task-instruction]', err);
    return res.status(200).json(buildFallback(taskId, taskLabel, seeds));
  }
}

async function handleCritique(req: VercelRequest, res: VercelResponse) {
  const {
    prompt, subTaskQuestion, taskId, communicationStrategy, learningStrategy,
  } = req.body;

  if (!prompt?.trim()) return res.status(400).json({ error: 'Prompt is required' });

  const commStr  = communicationStrategy ? JSON.stringify(communicationStrategy) : null;
  const learnStr = learningStrategy      ? JSON.stringify(learningStrategy)      : null;

  const system = `You are a brief, encouraging coding coach reviewing one answer a learner typed for a full-stack + AI agent development exercise.

Task: ${taskId || '(unspecified)'}
The question they were asked: "${subTaskQuestion || '(none given)'}"
${commStr  ? `Communication strategy: ${commStr}\n`  : ''}${learnStr ? `Learning strategy: ${learnStr}\n` : ''}
Judge only whether their answer directly and specifically addresses the question asked — not code quality, not grammar.
If it is specific and on-topic, say so briefly and warmly (hasSuggestions: false).
If it is vague, off-topic, or missing a key detail the question asked for, give ONE short, concrete, kind suggestion for what to add (hasSuggestions: true).
Keep feedback under 40 words. Return JSON only, no markdown fences:
{ "feedback": "...", "hasSuggestions": true | false }`;

  try {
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
        model:         ANTHROPIC_MODEL,
        max_tokens:    200,
        output_config: { effort: 'low' },
        system,
        messages: [{ role: 'user', content: `Their answer: "${prompt.trim()}"` }],
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Anthropic API error (${response.status}): ${(err as any)?.error?.message || 'Unknown'}`);
    }

    const completion = await response.json();
    const raw     = completion.content?.[0]?.text || '{}';
    const cleaned = raw.replace(/^```(?:json)?\n?/m, '').replace(/\n?```$/m, '').trim();

    let result: any;
    try {
      result = JSON.parse(cleaned);
    } catch {
      return res.status(200).json({ feedback: '', hasSuggestions: false });
    }

    return res.status(200).json({
      feedback:       result.feedback ?? '',
      hasSuggestions: !!result.hasSuggestions,
    });

  } catch (err: any) {
    console.error('[workflow-task-instruction:critique]', err);
    return res.status(200).json({ feedback: '', hasSuggestions: false });
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Signed-in users only — otherwise anyone who finds this URL can spend
  // our AI credits. The browser sends the token (src/lib/apiAuthFetch.ts).
  if (!(await requireUser(req, res))) return;

  if (req.body?.mode === 'critique') return handleCritique(req, res);
  return handleInstruction(req, res);
}
