// api/gh300-task-instruction.ts
// Handles three modes for GitHub Foundations (GH-300) cert prep, modeled
// directly on api/ai900-task-instruction.ts:
//   mode unset  → generate TaskInstruction (headline, subTasks, subTaskTeaching)
//   mode=evaluate → evaluate a learner's answer and return feedback
//   mode=hint   → give a nudge without revealing the full answer
//
// TASK_SEEDS below is the same content as MicrosoftGH300Page.tsx's own
// FALLBACK_SEEDS — reused here as grounding material the model adapts,
// the same way the fullstack/workflow task-instruction endpoints reuse
// their page's own fallback seeds.

import type { VercelRequest, VercelResponse } from './_lib/vercelTypes';
import { requireUser } from './_lib/requireUser.js';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL             = 'claude-sonnet-5-5';

interface SeedStep { teaching: string; question: string; }

const TASK_SEEDS: Record<string, SeedStep[]> = {
  git_fundamentals: [
    { teaching: 'Git is a distributed version control system. Every developer has a full copy of the repository history on their machine. The three key areas are: the Working Directory (files you edit), the Staging Area (files you\'ve marked for the next commit), and the Repository (the committed history).',
      question: 'In your own words, explain the difference between the Working Directory, the Staging Area, and the Repository in Git. Why does the Staging Area exist — what problem does it solve?' },
    { teaching: 'The four most essential Git commands are: `git init` (create a new repo), `git add` (stage changes), `git commit` (save a snapshot), and `git status` (see what\'s changed). A commit is a permanent snapshot of your staged changes with a message describing what changed.',
      question: 'You have just edited two files: README.md and index.html. You only want to commit the README change right now. Write the exact sequence of Git commands you would run — and explain what each command does.' },
    { teaching: 'Git uses SHA-1 hashes (40-character strings like `a3f9c2d…`) to uniquely identify every commit. `git log` shows the commit history. `git diff` shows what changed between versions. These are the core tools for understanding a project\'s history.',
      question: 'A teammate says "just revert to the commit from last Tuesday." What Git command would you use to see the list of commits and find the right one — and what information does each commit entry show you?' },
  ],
  github_overview: [
    { teaching: 'GitHub is a cloud platform built on top of Git. It adds collaboration features: a web interface, pull requests, issues, Actions, and more. The key difference: Git is the tool, GitHub is the platform. Other platforms (GitLab, Bitbucket) also use Git.',
      question: 'Explain the difference between Git and GitHub to someone who has never heard of either. Use an analogy — perhaps comparing Git to a tool and GitHub to a workshop where people use that tool together.' },
    { teaching: 'GitHub\'s main navigation areas: Repositories (your code), Issues (tasks/bugs), Pull Requests (proposed changes), Actions (automation), Projects (planning boards), and the Marketplace (third-party integrations). The profile page shows your contribution graph.',
      question: 'You join a new open-source project on GitHub. Name three things you would look at first to understand the project — and which GitHub feature or page would you use for each one?' },
    { teaching: 'GitHub offers three account types: Personal accounts (individual users), Organisation accounts (teams and companies), and Enterprise accounts (large organisations with advanced security). Repositories can be Public (anyone can see), Private (only invited people), or Internal (visible to org members).',
      question: 'The nextVillage platform is built by a small team and the code should only be visible to team members. Should the repository be Public, Private, or Internal — and what account type makes most sense for the organisation?' },
  ],
  repos_basics: [
    { teaching: 'Creating a repository: you can initialise on GitHub (with a README, .gitignore, and licence) or locally with `git init` then push. Cloning copies a remote repo to your machine: `git clone <url>`. Forking creates your own copy of someone else\'s repo on GitHub.',
      question: 'What is the difference between cloning and forking a repository? When would you clone, and when would you fork — give a real example for each.' },
    { teaching: 'A README.md is the front page of your repository — it should explain what the project does, how to install it, and how to contribute. A .gitignore file tells Git which files to never track (e.g. node_modules/, .env files with secrets). A LICENCE file defines how others can use your code.',
      question: 'You are creating a repository for a Nigerian community water-quality monitoring app. What would you include in the README.md — list at least four sections. Why is a .gitignore file especially important for this project?' },
    { teaching: 'Repository settings let you: rename or delete the repo, change visibility (public/private), manage collaborators, set up branch protection rules, and configure features like Issues and Wikis. The "About" section (description, topics, website) helps people discover your project.',
      question: 'After creating a repository, a teammate cannot push code even though you added them as a collaborator. What repository setting would you check — and what is the difference between a collaborator with "Read", "Write", and "Admin" access?' },
  ],
  commits_history: [
    { teaching: 'A good commit message follows the convention: a short subject line (50 chars max) in the imperative mood ("Add login feature", not "Added" or "Adding"), optionally followed by a blank line and a longer body explaining why the change was made.',
      question: 'Here are three commit messages: (1) "fixed stuff", (2) "Update README.md", (3) "Fix: resolve null pointer error when user profile is empty on first login". Rank them from worst to best and explain what makes a commit message useful for a team.' },
    { teaching: '`git log` shows commit history. `git log --oneline` gives a compact view. `git show <hash>` shows the full diff of one commit. `git blame <file>` shows who last changed each line. These tools help you understand why code is the way it is.',
      question: 'A bug was introduced sometime in the last two weeks. Describe the Git commands you would use to: (1) see all commits in that period, (2) find which commit introduced a specific line of code, and (3) see exactly what changed in that commit.' },
    { teaching: '`git revert <hash>` creates a new commit that undoes a previous one — safe for shared branches. `git reset` moves the branch pointer back — dangerous on shared branches. `git restore <file>` discards uncommitted changes to a file.',
      question: 'You pushed a commit that broke the main branch and your team is affected. Should you use `git revert` or `git reset` to fix it — and why does the answer change depending on whether others have already pulled that commit?' },
  ],
  branches_merging: [
    { teaching: 'A branch is a lightweight pointer to a commit. `git branch feature-login` creates a branch. `git checkout -b feature-login` creates and switches to it. `git switch` is the modern alternative to `git checkout` for switching branches. The default branch is usually called `main`.',
      question: 'Your team uses a branch-per-feature workflow. You are starting work on a "dark mode" feature. Write the exact Git commands to: (1) create a new branch called `feature/dark-mode`, (2) switch to it, and (3) verify you are on the correct branch.' },
    { teaching: 'Merging combines two branches. A fast-forward merge moves the pointer forward when there are no diverging commits. A three-way merge creates a new merge commit when branches have diverged. A merge conflict happens when two branches changed the same lines differently.',
      question: 'You are merging a feature branch into main and Git reports a merge conflict in `styles.css`. Describe step by step what you would do to resolve it — what does the conflict look like in the file, and what commands do you run after resolving it?' },
    { teaching: 'Rebasing rewrites commit history by replaying commits on top of another branch — it creates a linear history. `git rebase main` from a feature branch replays your feature commits on top of the latest main. The golden rule: never rebase commits that have been pushed to a shared branch.',
      question: 'Explain the difference between merging and rebasing using a diagram described in words. When would you choose rebase over merge — and what is the "golden rule" of rebasing and why does it matter?' },
  ],
  issues_projects: [
    { teaching: 'GitHub Issues are the primary way to track bugs, feature requests, and tasks. Each issue has: a title, description (Markdown), labels (e.g. "bug", "enhancement"), assignees, milestones, and a comment thread. Issues can be linked to pull requests and automatically closed when a PR merges.',
      question: 'Your team is building a crop disease detection app. Create a well-structured GitHub Issue for this bug: "The app crashes when a user uploads a photo larger than 5MB on a slow connection." Include a title, description with steps to reproduce, expected vs actual behaviour, and suggest two labels.' },
    { teaching: 'GitHub Projects is a flexible planning tool. You can create a board with columns (e.g. To Do, In Progress, Done) and add issues and pull requests as cards. Projects support custom fields, filters, and multiple views (Board, Table, Roadmap).',
      question: 'Your team has 12 open issues for a two-week sprint. Describe how you would set up a GitHub Project board to manage this sprint — what columns would you create, and how would you decide which issues go in each column?' },
    { teaching: 'Labels help categorise and filter issues. Milestones group issues by a deadline or release version. You can use closing keywords in commit messages or PR descriptions: "Fixes #42" or "Closes #42" will automatically close issue #42 when the PR merges.',
      question: 'What is the difference between a Label and a Milestone in GitHub Issues? Give an example of each for a project building a water quality monitoring app — and write a PR description line that would automatically close issue #17 when merged.' },
  ],
  pull_requests: [
    { teaching: 'A Pull Request (PR) is a proposal to merge changes from one branch into another. It shows a diff of all changes, allows inline comments on specific lines, and requires review before merging. PRs are the core collaboration mechanism on GitHub.',
      question: 'You have finished a feature on the `feature/user-auth` branch and want to merge it into `main`. Describe the steps to open a Pull Request on GitHub — what information should you include in the PR title and description to help your reviewers?' },
    { teaching: 'Code review on GitHub: reviewers can leave comments, suggest specific code changes (which the author can accept with one click), approve the PR, or request changes. A PR cannot be merged until all required reviewers have approved and all status checks pass.',
      question: 'You are reviewing a teammate\'s PR and notice a function that could cause a security vulnerability. How do you leave feedback — what is the difference between a regular comment, a "suggestion", and "requesting changes" in a GitHub code review?' },
    { teaching: 'Three merge strategies: (1) Create a merge commit — preserves full history. (2) Squash and merge — combines all PR commits into one clean commit on main. (3) Rebase and merge — replays commits linearly without a merge commit. Each has different implications for history readability.',
      question: 'Your team\'s main branch history is getting cluttered with many small "WIP" commits from feature branches. Which merge strategy would you recommend — merge commit, squash and merge, or rebase and merge? Justify your answer.' },
  ],
  discussions_wikis: [
    { teaching: 'GitHub Discussions is a forum-style feature for open-ended conversations that don\'t belong in Issues (which are for actionable tasks). Categories include Q&A, Announcements, Ideas, and General. Discussions can be marked as "answered" in Q&A mode.',
      question: 'Your open-source project gets a lot of questions like "How do I configure this for Windows?" and "What is your roadmap for 2025?" Should these be GitHub Issues or GitHub Discussions — and why is the distinction important for keeping your issue tracker clean?' },
    { teaching: 'GitHub Wiki provides a space for project documentation — installation guides, architecture decisions, API references. It is a separate Git repository you can clone and edit. Gists are lightweight, shareable code snippets — they are full Git repositories but designed for single files or small collections.',
      question: 'Your project has three types of content: (1) Step-by-step setup instructions, (2) A reusable Python function you want to share with the community, (3) A bug report. Which GitHub feature is best for each — Wiki, Gist, or Issue? Explain your reasoning.' },
    { teaching: 'Markdown is the formatting language used across GitHub — in READMEs, Issues, PRs, Discussions, and Wikis. Key syntax: `# Heading`, `**bold**`, `- list item`, `` `code` ``, `[link text](url)`, and fenced code blocks with triple backticks.',
      question: 'Write a short GitHub Issue description in Markdown that includes: a heading, a numbered list of steps to reproduce a bug, a code block showing an error message, and a link to a related issue (#23). Then explain why Markdown matters for collaboration.' },
  ],
  notifications_search: [
    { teaching: 'GitHub Notifications alert you to activity on repositories you watch, issues you are assigned to, or PRs you are reviewing. You can manage notifications by: watching/unwatching repos, setting notification preferences per repo, and using the Notifications inbox to triage.',
      question: 'You are contributing to five open-source projects and your GitHub notification inbox has 200 unread items. Describe two strategies you would use to manage this — using GitHub\'s notification settings — so you only see what actually needs your attention.' },
    { teaching: 'GitHub Search is powerful. You can search across all of GitHub or within a repo. Key qualifiers: `is:open`, `is:closed`, `label:bug`, `author:username`, `repo:owner/name`, `language:python`, `created:>2024-01-01`. The search bar also supports code, commits, users, and topics.',
      question: 'You want to find all open issues labelled "good first issue" in Python repositories created after January 2024, to find a project to contribute to. Write the GitHub search query you would use — and explain what each qualifier does.' },
  ],
  github_actions: [
    { teaching: 'GitHub Actions is a CI/CD platform built into GitHub. A Workflow is a YAML file in `.github/workflows/`. It is triggered by Events (push, pull_request, schedule, etc.), contains Jobs (groups of steps that run on a Runner), and each Job has Steps (individual commands or Actions).',
      question: 'Explain the relationship between a Workflow, a Job, a Step, and an Action in GitHub Actions. Use an analogy — perhaps a recipe (workflow) with cooking stages (jobs) and individual instructions (steps) that use kitchen tools (actions).' },
    { teaching: 'A basic workflow YAML structure defines a name, a trigger (`on:`), and `jobs:` — each job runs on a runner and lists `steps:`. The `uses` keyword references a pre-built Action. `run` executes a shell command.',
      question: 'Your team wants to automatically run tests every time someone pushes to the `main` branch. Describe what the workflow YAML file would need to contain — the trigger, the runner, and the steps. You do not need to write perfect YAML, but explain each section.' },
    { teaching: 'GitHub Actions has a Marketplace with thousands of pre-built Actions. Secrets (stored in repo or org settings) are used to pass API keys and passwords to workflows without exposing them in code. Artifacts let you save files produced by a workflow (e.g. build outputs, test reports).',
      question: 'Your workflow needs to deploy to a cloud server and requires an API key. How do you store and use this secret securely in GitHub Actions — and why should you never put the API key directly in the YAML file?' },
  ],
  codespaces: [
    { teaching: 'GitHub Codespaces is a cloud-based development environment. It spins up a container (based on a `devcontainer.json` config) with VS Code in the browser — pre-installed with your project\'s dependencies. You can code from any device without local setup.',
      question: 'A new contributor wants to work on your project but says "I can\'t install Node.js on my school computer." How would GitHub Codespaces solve this problem — and what file in your repository controls what tools are pre-installed in the Codespace?' },
    { teaching: 'Codespaces are billed by compute time and storage. Free tier: 60 core-hours/month for personal accounts. You can stop a Codespace when not in use to save hours. The `devcontainer.json` file specifies the base image, extensions, and post-create commands.',
      question: 'What is the difference between stopping and deleting a Codespace? When would you do each — and what happens to your uncommitted changes if you delete a Codespace without pushing?' },
  ],
  copilot: [
    { teaching: 'GitHub Copilot is an AI pair programmer that suggests code completions, entire functions, and tests as you type. It is powered by large language models trained on public code. It integrates with VS Code, JetBrains, and other editors. Copilot Chat allows conversational coding assistance.',
      question: 'You are writing a Python function to parse CSV files from water quality sensors. Describe how you would use GitHub Copilot to help — what would you type to trigger a useful suggestion, and how would you evaluate whether the suggestion is correct and safe to use?' },
    { teaching: 'Responsible use of Copilot: always review suggestions before accepting — Copilot can produce incorrect, insecure, or outdated code. It may reproduce code from its training data, raising potential licence concerns. Copilot is a tool to accelerate, not replace, developer judgement.',
      question: 'GitHub Copilot suggests a function that looks correct but you are not sure if it handles edge cases. What steps would you take before accepting and committing this suggestion — and what does this tell you about the role of AI tools in software development?' },
  ],
  project_boards: [
    { teaching: 'GitHub Projects (v2) supports multiple views: Board (Kanban), Table (spreadsheet), and Roadmap (timeline). Custom fields let you add priority, effort, sprint number, or any metadata. Items can be issues, PRs, or draft items. Projects can span multiple repositories.',
      question: 'Your team is planning a three-month development roadmap for a community app. Which GitHub Projects view would be most useful for each scenario: (1) seeing which tasks are blocked right now, (2) planning which features land in which month, (3) comparing effort estimates across all tasks?' },
    { teaching: 'Milestones group issues and PRs by a target date or version. They show a progress bar (open vs closed issues). Milestones are repository-specific, while Projects can span repos. Use milestones for version releases (v1.0, v1.1) and Projects for ongoing workflow management.',
      question: 'What is the difference between a GitHub Milestone and a GitHub Project? Give a concrete example of when you would use each for a team building a mobile app — and how do they complement each other?' },
  ],
  insights_analytics: [
    { teaching: 'GitHub Insights provides analytics for repositories and organisations. Key views: Pulse (activity summary for a period), Contributors (who committed what), Traffic (page views and clones), Commits (activity over time), and Code Frequency (additions vs deletions).',
      question: 'You are the maintainer of an open-source project and want to understand its health. Name three GitHub Insights views you would check — and what specific question each one helps you answer.' },
    { teaching: 'The Dependency Graph shows all packages your project depends on. Combined with Dependabot, GitHub can automatically open PRs to update vulnerable dependencies. The Security tab shows open security advisories for your dependencies.',
      question: 'Your repository uses 40 npm packages. How does GitHub help you stay aware of security vulnerabilities in those packages — name the two features involved and describe what each one does automatically.' },
  ],
  auth_permissions: [
    { teaching: 'GitHub authentication methods: Username/password (basic), Personal Access Tokens (PATs — used instead of passwords for API and Git operations), SSH Keys (for Git operations over SSH), and OAuth Apps / GitHub Apps (for third-party integrations). Two-factor authentication (2FA) adds a second verification step.',
      question: 'A developer on your team wants to push code from a CI/CD pipeline to a private GitHub repository. Should they use their password, a Personal Access Token, or an SSH key — and why is using a password directly a bad practice for automated systems?' },
    { teaching: 'Repository permission levels: Read (view and clone), Triage (manage issues/PRs, no code push), Write (push code), Maintain (manage repo settings, no destructive actions), Admin (full control). Organisation roles: Owner, Member, Outside Collaborator.',
      question: 'You are onboarding three people to your GitHub organisation: (1) a junior developer who will write code, (2) a project manager who needs to manage issues but not push code, (3) a security auditor who only needs to read the code. What permission level would you assign each person — and why?' },
    { teaching: 'SSH keys: you generate a key pair (public + private). The public key goes on GitHub, the private key stays on your machine. PATs have scopes (repo, workflow, read:org, etc.) that limit what the token can do. Fine-grained PATs (newer) let you restrict access to specific repositories.',
      question: 'What is the difference between a classic Personal Access Token and a fine-grained Personal Access Token on GitHub? Which is more secure for a token that only needs to read one specific private repository — and why?' },
  ],
  security_features: [
    { teaching: 'GitHub\'s security features: Dependabot (automated dependency updates and vulnerability alerts), Secret Scanning (detects accidentally committed API keys and passwords), Code Scanning (static analysis for security vulnerabilities using CodeQL or third-party tools), and Security Advisories (for disclosing vulnerabilities responsibly).',
      question: 'A developer accidentally commits an AWS API key to a public repository. Which GitHub security feature would detect this — and what should the developer do immediately after discovering the commit, even after deleting it from the repo?' },
    { teaching: 'Branch protection rules prevent force-pushes, require PR reviews before merging, require status checks to pass, and can require signed commits. These are configured in repository Settings → Branches. CODEOWNERS files automatically assign reviewers based on which files changed.',
      question: 'Your team\'s `main` branch keeps getting broken by direct pushes. Describe two branch protection rules you would enable — and explain what each one prevents. What is a CODEOWNERS file and how does it complement branch protection?' },
    { teaching: 'Security policies: a SECURITY.md file in the repository root tells users how to responsibly report vulnerabilities (rather than opening a public issue). GitHub\'s Private Vulnerability Reporting feature lets researchers report issues privately. Security Advisories let maintainers draft and publish CVEs.',
      question: 'You maintain an open-source library used by thousands of developers. Someone emails you saying they found a serious security vulnerability. What GitHub features would you use to: (1) receive the report privately, (2) coordinate a fix without public disclosure, and (3) notify users once patched?' },
  ],
  org_admin: [
    { teaching: 'Organisation settings control: member privileges (can members create repos?), default repository visibility, base permissions for all members, team management, and billing. Teams within an org can be given access to specific repositories with specific permission levels.',
      question: 'You are setting up a GitHub Organisation for a 20-person development team. Describe three organisation-level settings you would configure on day one — and explain why each one matters for security or workflow.' },
    { teaching: 'Repository rulesets (the modern replacement for branch protection rules) can be applied at the organisation level — protecting all repos at once. They support: required reviews, status checks, signed commits, and restricting who can push to protected branches.',
      question: 'What is the advantage of using organisation-level rulesets instead of setting branch protection rules on each repository individually — especially for an organisation with 50 repositories?' },
    { teaching: 'The audit log records all actions taken in an organisation: who changed what settings, who was added or removed, which repos were created or deleted. It is essential for security compliance. Enterprise accounts can stream audit logs to external SIEM tools.',
      question: 'A repository was accidentally made public last night and you need to find out who changed the visibility setting and when. Which GitHub feature would you use — and what information would the audit log entry contain?' },
  ],
  practice_exam: [
    { teaching: 'The GH-300 GitHub Foundations exam has approximately 75 questions, a 120-minute time limit, and requires a score of 700/1000 to pass. Questions are scenario-based. Domain 3 (Collaboration) carries the most weight at 30%, followed by Domain 1 (Git & GitHub) at 22%.',
      question: 'Rate your confidence in each domain from 1 (not confident) to 5 (very confident): D1 (Git & GitHub), D2 (Repositories), D3 (Collaboration), D4 (Modern Dev), D5 (Project Management), D6 (Security & Admin). This helps focus the practice questions on your weakest areas.' },
    { teaching: 'Exam tip: identify the trigger words. "Propose changes for review" → Pull Request. "Track a bug or task" → Issue. "Automate on push" → GitHub Actions. "Cloud dev environment" → Codespaces. "AI code suggestions" → Copilot. "Detect leaked secrets" → Secret Scanning.',
      question: 'Practice question 1: A team wants to ensure that no code is merged into `main` without at least two approvals and all automated tests passing. Which GitHub feature do they configure — and where in the GitHub interface would they find this setting?' },
    { teaching: 'Common exam traps: (1) Git vs GitHub — know which features are Git (local) vs GitHub (platform). (2) Fork vs Clone — fork is for contributing to others\' repos; clone is for working locally. (3) Revert vs Reset — revert is safe for shared branches; reset rewrites history.',
      question: 'Practice question 2: A developer wants to contribute to an open-source project they do not have write access to. They want to make changes and propose them to the original project. What is the correct workflow — and what is the first step they must take on GitHub before writing any code?' },
  ],
};

// ─── Cost logger (fire-and-forget) ───────────────────────────────────────────
function logCost(action: string, inputTokens: number, outputTokens: number) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseKey || (!inputTokens && !outputTokens)) return;
  const MTok = 1_000_000;
  const estimatedCost = (inputTokens / MTok) * 2.00 + (outputTokens / MTok) * 10.00;
  fetch(`${supabaseUrl}/rest/v1/api_cost_log`, {
    method: 'POST',
    headers: {
      'Content-Type':  'application/json',
      'apikey':        supabaseKey,
      'Authorization': `Bearer ${supabaseKey}`,
      'Prefer':        'return=minimal',
    },
    body: JSON.stringify({
      page:               'MicrosoftGH300Page',
      provider:           'anthropic',
      model:              MODEL,
      action,
      input_tokens:       inputTokens,
      output_tokens:      outputTokens,
      cache_hit_tokens:   0,
      cache_write_tokens: 0,
      estimated_cost_usd: estimatedCost,
      logged_at:          new Date().toISOString(),
    }),
  }).catch(() => {});
}

async function callClaude(system: string, user: string, maxTokens = 1200, action = 'generate'): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');

  const res = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type':      'application/json',
      'x-api-key':         apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model:      MODEL,
      max_tokens: maxTokens,
      output_config: { effort: 'low' },
      system,
      messages: [{ role: 'user', content: user }],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error('[gh300-task-instruction] Anthropic error:', res.status, err);
    throw new Error(`Anthropic API error: ${res.status}`);
  }

  const data = await res.json();
  logCost(action, data.usage?.input_tokens ?? 0, data.usage?.output_tokens ?? 0);
  return data.content?.[0]?.text ?? '';
}

// ── Mode: generate TaskInstruction ──────────────────────────────────────────

async function generateInstruction(body: any): Promise<object> {
  const { topicId, topicLabel, domain, completedTopics = [], communicationStrategy, learningStrategy } = body;

  const personalityHint = [
    communicationStrategy ? `Communication style: ${JSON.stringify(communicationStrategy)}` : '',
    learningStrategy      ? `Learning approach: ${JSON.stringify(learningStrategy)}`          : '',
  ].filter(Boolean).join('\n');

  const seeds = TASK_SEEDS[topicId];
  const seedText = seeds
    ? seeds.map((s, i) => `Step ${i + 1}:\n  Teaching: ${s.teaching}\n  Question: ${s.question}`).join('\n\n')
    : '';

  const system = `You are a GH-300 (GitHub Foundations) certification coach for young women in Oloibiri, Bayelsa State, Nigeria, learning through the nextVillage platform at the Davidson AI Futures Lab.

Your role: generate Socratic teaching questions — not explanations. Make the learner think and articulate understanding in their own words. Every example must connect to their lived context: creek fishing, cassava farming, the OWFA, oil contamination history, community radio, the nextVillage platform itself.

${personalityHint}

RESPONSE FORMAT — return ONLY valid JSON, no markdown fences:
{
  "headline": "short topic title",
  "context": "Domain X: short domain label",
  "subTasks": ["question 1", "question 2", "question 3"],
  "subTaskTeaching": ["concept behind Q1", "concept behind Q2", "concept behind Q3"],
  "examplePrompt": "copy of subTasks[0]"
}

Rules:
- 3 subTasks and 3 matching subTaskTeaching entries always
- subTaskTeaching: 2–3 sentences of exam concept — the "Concept" panel the learner reads before answering
- subTasks: Socratic questions grounded in Oloibiri / nextVillage context — never generic
- Escalate difficulty: Q1 foundational, Q2 applied, Q3 exam-style scenario
- No bullet lists inside JSON string values — use plain prose`;

  const user = `Generate a TaskInstruction for GH-300 topic: "${topicLabel}" (Domain ${domain}, id: ${topicId}).
${seedText ? `Seed content to adapt and personalise:\n\n${seedText}\n` : ''}
Already completed topics: ${completedTopics.join(', ') || 'none — this is the first topic'}.`;

  const raw  = await callClaude(system, user, 1200, 'generate');
  const json = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(json);
}

// ── Mode: evaluate answer ────────────────────────────────────────────────────

async function evaluateAnswer(body: any): Promise<object> {
  const { topicId, domain, subTaskQuestion, subTaskTeaching, userAnswer, communicationStrategy } = body;

  const personalityHint = communicationStrategy
    ? `Adapt feedback tone to: ${JSON.stringify(communicationStrategy)}`
    : '';

  const system = `You are a GH-300 certification coach evaluating a learner's answer. Be warm, precise, and honest.

${personalityHint}

RESPONSE FORMAT — return ONLY valid JSON, no markdown fences:
{
  "feedback": "2–4 sentence coaching response — acknowledge what is correct, correct what is wrong, ask a follow-up thought",
  "hasSuggestions": true or false,
  "explanation": "optional: 1–2 sentences of deeper exam insight if the answer was strong"
}

hasSuggestions: true if the answer is missing key concepts or contains errors.
hasSuggestions: false if the answer demonstrates solid understanding.
Never give away the full answer — coach toward understanding.`;

  const user = `GH-300 topic: "${topicId}" (Domain ${domain})
Concept taught: "${subTaskTeaching}"
Question asked: "${subTaskQuestion}"
Learner's answer: "${userAnswer}"`;

  const raw  = await callClaude(system, user, 600, 'evaluate');
  const json = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(json);
}

// ── Mode: hint ───────────────────────────────────────────────────────────────

async function generateHint(body: any): Promise<object> {
  const { topicId, domain, subTaskQuestion, userAnswer } = body;

  const system = `You are a GH-300 certification coach giving a learner a nudge — not the answer.

RESPONSE FORMAT — return ONLY valid JSON, no markdown fences:
{
  "hint": "1–2 sentence nudge that redirects thinking without revealing the answer"
}

Rules: do not confirm or deny specific parts of their answer. Point toward a concept or ask a guiding question.`;

  const user = `Topic: "${topicId}" (Domain ${domain})
Question: "${subTaskQuestion}"
Draft answer so far: "${userAnswer}"`;

  const raw  = await callClaude(system, user, 300, 'hint');
  const json = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(json);
}

// ── Main handler ─────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST')   return res.status(405).json({ error: 'Method not allowed' });

  // Signed-in users only — otherwise anyone who finds this URL can spend
  // our AI credits. The browser sends the token (src/lib/apiAuthFetch.ts).
  if (!(await requireUser(req, res))) return;

  try {
    const body = req.body ?? {};
    const { mode } = body;

    console.log(`[gh300-task-instruction] mode=${mode ?? 'generate'}, topic=${body.topicId}`);

    switch (mode) {
      case 'evaluate': {
        const result = await evaluateAnswer(body);
        return res.status(200).json(result);
      }
      case 'hint': {
        const result = await generateHint(body);
        return res.status(200).json(result);
      }
      default: {
        const result = await generateInstruction(body);
        return res.status(200).json(result);
      }
    }
  } catch (err: any) {
    console.error('[gh300-task-instruction] Error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
