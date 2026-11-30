// src/components/GitHubTeamPanel.tsx
// Real peer-to-peer GitHub collaboration: two learners pair on a shared
// repo via a join code, then one creates a branch and opens a pull
// request while the other reviews (the real GitHub Reviews API, which
// blocks self-approval) and merges it. Each learner uses their OWN
// personal access token in their OWN browser session — coordination state
// lives in the `team_dev_projects` table, synced live via Supabase
// realtime, since (unlike GitHubPanel's token-only local state) two
// different people's sessions need to see each other's progress.
//
// No custom diff viewer — the review step deep-links to the real pull
// request on github.com; only Approve/Merge are driven from here.

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Key, Users, CheckCircle, Loader2, AlertCircle, Copy, Check,
  Eye, EyeOff, ChevronDown, ChevronRight, ExternalLink, GitPullRequest,
  GitBranch, Upload, ShieldCheck,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../hooks/useAuth';
import { ghFetch, toBase64, slugify } from '../lib/githubApi';

interface GitHubTeamPanelProps {
  sessionName: string;
  /** Fired once, the moment a pull request for this project merges. */
  onMerged?: (projectId: string) => void;
}

interface DraftFile { path: string; content: string; }

type ProjectStatus =
  | 'awaiting_partner' | 'partner_joined' | 'repo_created'
  | 'partner_invited' | 'partner_collaborator' | 'branch_pushed'
  | 'pr_open' | 'pr_approved' | 'merged';

interface TeamDevProject {
  id: string;
  owner_user_id: string;
  partner_user_id: string | null;
  join_code: string;
  owner_github_username: string | null;
  partner_github_username: string | null;
  repo_name: string | null;
  repo_full_name: string | null;
  default_branch: string;
  status: ProjectStatus;
  current_round: number;
  current_author_user_id: string | null;
  current_branch_name: string | null;
  current_pr_number: number | null;
  current_pr_url: string | null;
}

const POLL_MS = 5000;

const GitHubTeamPanel: React.FC<GitHubTeamPanelProps> = ({ sessionName, onMerged }) => {
  const { user } = useAuth();

  // Local-only, per-browser: each learner's own PAT, never persisted.
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);
  const [githubUser, setGithubUser] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [project, setProject] = useState<TeamDevProject | null>(null);
  const [loadingProject, setLoadingProject] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  // The partner's own small set of files for this round — typed/pasted here,
  // not pulled from another activity, so this panel has no dependency on
  // what else a learner may have built elsewhere.
  const [draftFiles, setDraftFiles] = useState<DraftFile[]>([]);
  const [draftPath, setDraftPath] = useState('');
  const [draftContent, setDraftContent] = useState('');

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const appendLog = useCallback((msg: string) => setLog(prev => [...prev, msg]), []);

  const copyText = useCallback((text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  }, []);

  const isOwner = !!project && !!user && project.owner_user_id === user.id;
  const isPartner = !!project && !!user && project.partner_user_id === user.id;

  const mergedNotifiedRef = useRef<string | null>(null);
  useEffect(() => {
    if (project?.status === 'merged' && mergedNotifiedRef.current !== project.id) {
      mergedNotifiedRef.current = project.id;
      onMerged?.(project.id);
    }
  }, [project, onMerged]);

  // ── Load the learner's own project (if any), then subscribe to realtime updates ──
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    const load = async () => {
      const { data } = await supabase
        .from('team_dev_projects')
        .select('*')
        .or(`owner_user_id.eq.${user.id},partner_user_id.eq.${user.id}`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled) {
        setProject(data as TeamDevProject | null);
        setLoadingProject(false);
      }
    };
    load();

    const channel = supabase
      .channel(`team-dev-project-${user.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'team_dev_projects' }, payload => {
        const row = payload.new as TeamDevProject;
        if (row.owner_user_id === user.id || row.partner_user_id === user.id) {
          setProject(row);
        }
      })
      .subscribe();

    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [user?.id]);

  // ── Validate PAT ───────────────────────────────────────────────────────────
  const validateToken = useCallback(async () => {
    if (!token.trim()) return;
    setValidating(true); setTokenValid(null);
    try {
      const me = await ghFetch('/user', token);
      setGithubUser(me.login);
      setTokenValid(true);
    } catch {
      setTokenValid(false);
    } finally { setValidating(false); }
  }, [token]);

  // ── Create a new paired project (becomes owner) ─────────────────────────────
  const createProject = useCallback(async () => {
    if (!user?.id) return;
    setBusy(true); setError(null);
    try {
      const { data: code } = await supabase.rpc('generate_team_dev_join_code');
      const { data, error: insertErr } = await supabase
        .from('team_dev_projects')
        .insert({ owner_user_id: user.id, join_code: code, owner_github_username: githubUser })
        .select('*')
        .single();
      if (insertErr) throw insertErr;
      setProject(data as TeamDevProject);
    } catch (err: any) {
      setError(err.message || 'Could not create project');
    } finally { setBusy(false); }
  }, [user, githubUser]);

  // ── Join a partner's project via their code ─────────────────────────────────
  const joinProject = useCallback(async () => {
    if (!joinCodeInput.trim()) return;
    setBusy(true); setError(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc('join_team_dev_project', { p_join_code: joinCodeInput.trim() });
      if (rpcErr) throw rpcErr;
      // Record the partner's GitHub username now that they've validated a token.
      if (githubUser) {
        await supabase.from('team_dev_projects').update({ partner_github_username: githubUser }).eq('id', (data as TeamDevProject).id);
      }
      setProject({ ...(data as TeamDevProject), partner_github_username: githubUser });
    } catch (err: any) {
      setError(err.message || 'Invalid or already-used join code');
    } finally { setBusy(false); }
  }, [joinCodeInput, githubUser]);

  // ── Owner: create the shared repo + scaffold commit ─────────────────────────
  const createRepo = useCallback(async () => {
    if (!project || !token) return;
    setBusy(true); setError(null); setLog([]);
    try {
      appendLog('Creating repository...');
      const repoName = slugify(sessionName);
      const data = await ghFetch('/user/repos', token, 'POST', {
        name: repoName, description: 'Team Software Development — paired GitHub practice', private: false, auto_init: false,
      });
      appendLog('Pushing scaffold commit so the repo has a default branch...');
      await ghFetch(`/repos/${data.owner.login}/${data.name}/contents/README.md`, token, 'PUT', {
        message: 'Initial commit — project scaffold',
        content: toBase64(`# ${sessionName}\n\nA paired Team Software Development practice repo.\n`),
      });
      await supabase.from('team_dev_projects').update({
        repo_name: data.name, repo_full_name: data.full_name, default_branch: data.default_branch || 'main',
        status: 'repo_created',
      }).eq('id', project.id);
      appendLog('✅ Repository ready.');
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  }, [project, token, sessionName, appendLog]);

  // ── Owner: invite the partner as a collaborator ──────────────────────────────
  const invitePartner = useCallback(async () => {
    if (!project?.repo_full_name || !project.partner_github_username || !token) return;
    setBusy(true); setError(null);
    try {
      appendLog(`Inviting @${project.partner_github_username} as a collaborator...`);
      await ghFetch(`/repos/${project.repo_full_name}/collaborators/${project.partner_github_username}`, token, 'PUT');
      await supabase.from('team_dev_projects').update({ status: 'partner_invited' }).eq('id', project.id);
      appendLog('✅ Invitation sent.');
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  }, [project, token, appendLog]);

  // ── Partner: auto-accept the pending invite ──────────────────────────────────
  const acceptInvite = useCallback(async () => {
    if (!token || !project) return;
    setBusy(true); setError(null);
    try {
      appendLog('Checking for a pending invitation...');
      const invitations = await ghFetch('/user/repository_invitations', token);
      const invite = (invitations || []).find((inv: any) => inv.repository?.full_name === project.repo_full_name);
      if (!invite) {
        setError('No pending invitation found yet — check your GitHub email, or ask your partner to invite you first.');
        return;
      }
      await ghFetch(`/user/repository_invitations/${invite.id}`, token, 'PATCH');
      await supabase.from('team_dev_projects').update({ status: 'partner_collaborator' }).eq('id', project.id);
      appendLog('✅ Invitation accepted — you are now a collaborator.');
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  }, [token, project, appendLog]);

  const addDraftFile = useCallback(() => {
    if (!draftPath.trim() || !draftContent.trim()) return;
    setDraftFiles(prev => [...prev.filter(f => f.path !== draftPath.trim()), { path: draftPath.trim(), content: draftContent }]);
    setDraftPath(''); setDraftContent('');
  }, [draftPath, draftContent]);

  const removeDraftFile = useCallback((path: string) => {
    setDraftFiles(prev => prev.filter(f => f.path !== path));
  }, []);

  // ── Partner: create a branch, push their files, open a PR ───────────────────
  const filesToPush = draftFiles;
  const pushBranchAndOpenPR = useCallback(async () => {
    if (!project?.repo_full_name || !token || filesToPush.length === 0) return;
    setBusy(true); setError(null);
    try {
      const branchName = `round-${project.current_round}-${slugify(githubUser || 'partner')}`;
      appendLog(`Creating branch ${branchName}...`);
      const baseRef = await ghFetch(`/repos/${project.repo_full_name}/git/ref/heads/${project.default_branch}`, token);
      await ghFetch(`/repos/${project.repo_full_name}/git/refs`, token, 'POST', {
        ref: `refs/heads/${branchName}`, sha: baseRef.object.sha,
      });

      for (let i = 0; i < filesToPush.length; i++) {
        const file = filesToPush[i];
        appendLog(`Pushing ${file.path} (${i + 1}/${filesToPush.length})...`);
        try {
          await ghFetch(`/repos/${project.repo_full_name}/contents/${file.path}`, token, 'PUT', {
            message: `Add ${file.path}`, content: toBase64(file.content), branch: branchName,
          });
        } catch (fileErr: any) {
          appendLog(`  ⚠ Skipped ${file.path}: ${fileErr.message}`);
        }
      }

      appendLog('Opening pull request...');
      const pr = await ghFetch(`/repos/${project.repo_full_name}/pulls`, token, 'POST', {
        title: `Round ${project.current_round}: ${sessionName}`,
        head: branchName, base: project.default_branch,
        body: 'Opened as part of the Team Software Development practice.',
      });

      await supabase.from('team_dev_projects').update({
        status: 'pr_open', current_branch_name: branchName, current_pr_number: pr.number, current_pr_url: pr.html_url,
      }).eq('id', project.id);
      appendLog('✅ Pull request opened — your partner can now review it.');
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  }, [project, token, filesToPush, githubUser, sessionName, appendLog]);

  // ── Owner: approve the real PR (GitHub blocks self-approval) ─────────────────
  const approvePR = useCallback(async () => {
    if (!project?.repo_full_name || !project.current_pr_number || !token) return;
    setBusy(true); setError(null);
    try {
      appendLog('Submitting review...');
      await ghFetch(`/repos/${project.repo_full_name}/pulls/${project.current_pr_number}/reviews`, token, 'POST', { event: 'APPROVE' });
      await supabase.from('team_dev_projects').update({ status: 'pr_approved' }).eq('id', project.id);
      appendLog('✅ Approved.');
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  }, [project, token, appendLog]);

  // ── Owner: merge once mergeable is known ─────────────────────────────────────
  const mergePR = useCallback(async () => {
    if (!project?.repo_full_name || !project.current_pr_number || !token) return;
    setBusy(true); setError(null);
    try {
      appendLog('Checking mergeability...');
      let pr = await ghFetch(`/repos/${project.repo_full_name}/pulls/${project.current_pr_number}`, token);
      let attempts = 0;
      while (pr.mergeable === null && attempts < 10) {
        await new Promise(r => setTimeout(r, 1500));
        pr = await ghFetch(`/repos/${project.repo_full_name}/pulls/${project.current_pr_number}`, token);
        attempts++;
      }
      if (!pr.mergeable) {
        setError(`Not mergeable (${pr.mergeable_state}) — check the PR on github.com.`);
        return;
      }
      appendLog('Merging...');
      await ghFetch(`/repos/${project.repo_full_name}/pulls/${project.current_pr_number}/merge`, token, 'PUT');
      await supabase.from('team_dev_projects').update({ status: 'merged' }).eq('id', project.id);
      appendLog('✅ Merged!');
    } catch (err: any) {
      setError(err.message);
    } finally { setBusy(false); }
  }, [project, token, appendLog]);

  // Prefer the realtime event, but poll gently as a fallback (e.g. if the
  // realtime channel drops) rather than hammering the GitHub API directly.
  useEffect(() => {
    if (!user?.id || !project || project.status === 'merged') {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }
    pollRef.current = setInterval(async () => {
      const { data } = await supabase.from('team_dev_projects').select('*').eq('id', project.id).single();
      if (data) setProject(data as TeamDevProject);
    }, POLL_MS);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [user?.id, project]);

  if (loadingProject) {
    return <div className="flex items-center justify-center h-full text-gray-500 text-sm">Loading...</div>;
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto" style={{ background: '#0d1117' }}>
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-800 flex-shrink-0">
        <Users size={20} className="text-white" />
        <div>
          <p className="text-sm font-bold text-white">Team Software Development</p>
          <p className="text-[11px] text-gray-500">Real branches, pull requests, and code review with a partner</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 stack-y-5">

        {/* ── GitHub guides, linked out rather than reproduced ── */}
        <div className="rounded-xl border border-gray-800 overflow-hidden">
          <button onClick={() => setGuideOpen(p => !p)}
            className="w-full flex items-center justify-between px-4 py-3 bg-gray-900 hover:bg-gray-800 transition-colors">
            <div className="flex items-center gap-2">
              <Key size={13} className="text-amber-400" />
              <span className="text-xs font-bold text-amber-400 uppercase tracking-wide">How this works</span>
            </div>
            {guideOpen ? <ChevronDown size={13} className="text-gray-600" /> : <ChevronRight size={13} className="text-gray-600" />}
          </button>
          {guideOpen && (
            <div className="px-4 py-4 stack-y-2 border-t border-gray-800 bg-gray-950">
              <p className="text-xs text-gray-300 leading-relaxed">
                One of you creates a shared repo and invites the other as a collaborator. The partner creates a
                branch, pushes a new file, and opens a pull request. The owner reviews the real diff on GitHub and
                approves + merges it — GitHub won't let you approve your own pull request, which is the whole point
                of having two people.
              </p>
              {[
                { text: 'GitHub Flow (the branch → PR → merge model this uses)', link: 'https://docs.github.com/en/get-started/using-github/github-flow' },
                { text: 'About pull requests', link: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests' },
                { text: 'About code review', link: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews' },
                { text: 'Create a classic personal access token (needs the "repo" scope)', link: 'https://github.com/settings/tokens/new' },
              ].map(({ text, link }) => (
                <a key={link} href={link} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300">
                  <ExternalLink size={10} /> {text}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* ── Connect PAT (both roles need their own) ── */}
        <div className={`rounded-xl border overflow-hidden ${tokenValid ? 'border-gray-800' : 'border-purple-500/40'}`}>
          <div className="px-4 py-3 bg-gray-900 border-b border-gray-800">
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">Connect your own GitHub account</p>
          </div>
          <div className="px-4 py-4 stack-y-3">
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={e => { setToken(e.target.value); setTokenValid(null); }}
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 outline-hidden focus:border-purple-500 pr-10 font-mono"
              />
              <button onClick={() => setShowToken(p => !p)} className="absolute right-3 top-2.5 text-gray-600 hover:text-gray-400">
                {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            {tokenValid === false && <p className="text-xs text-red-400 flex items-center gap-1"><AlertCircle size={11} /> Invalid token</p>}
            {tokenValid === true && <p className="text-xs text-emerald-400 flex items-center gap-1"><CheckCircle size={11} /> Connected as @{githubUser}</p>}
            <button onClick={validateToken} disabled={validating || !token.trim() || tokenValid === true}
              className="w-full py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-40" style={{ background: '#6e40c9', color: 'white' }}>
              {validating ? <span className="flex items-center justify-center gap-2"><Loader2 size={13} className="animate-spin" /> Verifying...</span> : tokenValid === true ? '✓ Connected' : 'Connect to GitHub'}
            </button>
          </div>
        </div>

        {/* ── No project yet: create or join ── */}
        {!project && tokenValid && (
          <div className="rounded-xl border border-purple-500/40 overflow-hidden">
            <div className="px-4 py-3 bg-gray-900 border-b border-gray-800">
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">Pair up with a partner</p>
            </div>
            <div className="px-4 py-4 stack-y-4">
              <div>
                <button onClick={createProject} disabled={busy}
                  className="w-full py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-40" style={{ background: '#6e40c9', color: 'white' }}>
                  {busy ? <Loader2 size={13} className="animate-spin mx-auto" /> : 'Start a new project'}
                </button>
                <p className="text-[10px] text-gray-600 mt-1">You'll get a code to share with your partner.</p>
              </div>
              <div className="flex items-center gap-2"><div className="flex-1 h-px bg-gray-800" /><span className="text-[10px] text-gray-600">or</span><div className="flex-1 h-px bg-gray-800" /></div>
              <div className="flex gap-2">
                <input value={joinCodeInput} onChange={e => setJoinCodeInput(e.target.value.toUpperCase())} placeholder="Enter your partner's code"
                  className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono outline-hidden focus:border-purple-500" />
                <button onClick={joinProject} disabled={busy || !joinCodeInput.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-40" style={{ background: '#21262d', color: 'white' }}>
                  Join
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── Paired, waiting for the other person ── */}
        {project && project.status === 'awaiting_partner' && isOwner && (
          <div className="rounded-xl border border-amber-500/40 p-4">
            <p className="text-xs text-gray-300 mb-2">Share this code with your partner:</p>
            <div className="flex items-center gap-2">
              <code className="text-2xl font-bold font-mono text-amber-400 tracking-widest">{project.join_code}</code>
              <button onClick={() => copyText(project.join_code, 'code')} className="text-gray-600 hover:text-gray-400">
                {copied === 'code' ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              </button>
            </div>
            <p className="text-[10px] text-gray-600 mt-2 flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Waiting for your partner to join...</p>
          </div>
        )}

        {/* ── Owner: create repo ── */}
        {project && isOwner && project.status === 'partner_joined' && (
          <div className="rounded-xl border border-purple-500/40 p-4 stack-y-3">
            <p className="text-xs text-gray-300">Your partner joined! Create the shared repository.</p>
            <button onClick={createRepo} disabled={busy} className="w-full py-2 rounded-lg text-sm font-bold disabled:opacity-40" style={{ background: '#6e40c9', color: 'white' }}>
              {busy ? <Loader2 size={13} className="animate-spin mx-auto" /> : 'Create repository'}
            </button>
          </div>
        )}

        {/* ── Owner: invite partner once they have a GitHub username on file ── */}
        {project && isOwner && project.status === 'repo_created' && (
          <div className="rounded-xl border border-purple-500/40 p-4 stack-y-3">
            {project.partner_github_username ? (
              <>
                <p className="text-xs text-gray-300">Invite @{project.partner_github_username} to collaborate on {project.repo_full_name}.</p>
                <button onClick={invitePartner} disabled={busy} className="w-full py-2 rounded-lg text-sm font-bold disabled:opacity-40" style={{ background: '#6e40c9', color: 'white' }}>
                  {busy ? <Loader2 size={13} className="animate-spin mx-auto" /> : 'Invite as collaborator'}
                </button>
              </>
            ) : (
              <p className="text-xs text-gray-500 flex items-center gap-1"><Loader2 size={11} className="animate-spin" /> Waiting for your partner to connect their GitHub account...</p>
            )}
          </div>
        )}

        {/* ── Partner: accept the invite ── */}
        {project && isPartner && project.status === 'partner_invited' && (
          <div className="rounded-xl border border-purple-500/40 p-4 stack-y-3">
            <p className="text-xs text-gray-300">You've been invited to {project.repo_full_name}.</p>
            <button onClick={acceptInvite} disabled={busy} className="w-full py-2 rounded-lg text-sm font-bold disabled:opacity-40" style={{ background: '#6e40c9', color: 'white' }}>
              {busy ? <Loader2 size={13} className="animate-spin mx-auto" /> : 'Accept invitation'}
            </button>
            <p className="text-[10px] text-gray-600">If this doesn't work, check your email for GitHub's invitation and accept it there.</p>
          </div>
        )}

        {/* ── Partner: branch + push + open PR ── */}
        {project && isPartner && project.status === 'partner_collaborator' && (
          <div className="rounded-xl border border-purple-500/40 p-4 stack-y-3">
            <p className="text-xs text-gray-300">Add a file or two, then push them on a new branch and open a pull request.</p>
            <div className="flex gap-2">
              <input value={draftPath} onChange={e => setDraftPath(e.target.value)} placeholder="e.g. hello.md"
                className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono outline-hidden focus:border-purple-500" />
            </div>
            <textarea value={draftContent} onChange={e => setDraftContent(e.target.value)} placeholder="File contents..." rows={3}
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono outline-hidden focus:border-purple-500" />
            <button onClick={addDraftFile} disabled={!draftPath.trim() || !draftContent.trim()}
              className="w-full py-1.5 rounded-lg text-xs font-bold disabled:opacity-40" style={{ background: '#21262d', color: 'white' }}>
              + Add file
            </button>
            {filesToPush.length > 0 && (
              <div className="rounded-lg bg-gray-950 border border-gray-800 p-3">
                <p className="text-[10px] text-gray-500 uppercase font-bold mb-2">Files to push ({filesToPush.length})</p>
                <div className="stack-y-1 max-h-32 overflow-y-auto">
                  {filesToPush.map(f => (
                    <div key={f.path} className="flex items-center justify-between gap-2 text-[10px] text-gray-400">
                      <span className="flex items-center gap-2"><GitBranch size={9} className="text-gray-700 flex-shrink-0" /> {f.path}</span>
                      <button onClick={() => removeDraftFile(f.path)} className="text-gray-600 hover:text-red-400">×</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <button onClick={pushBranchAndOpenPR} disabled={busy || filesToPush.length === 0}
              className="w-full py-2 rounded-lg text-sm font-bold disabled:opacity-40 flex items-center justify-center gap-2" style={{ background: '#6e40c9', color: 'white' }}>
              {busy ? <Loader2 size={13} className="animate-spin" /> : <><Upload size={13} /> Push branch & open PR</>}
            </button>
          </div>
        )}
        {project && isOwner && project.status === 'partner_collaborator' && (
          <p className="text-xs text-gray-500 flex items-center gap-1"><Loader2 size={11} className="animate-spin" /> Waiting for your partner to open a pull request...</p>
        )}

        {/* ── PR open: owner reviews on github.com, then approves/merges here ── */}
        {project && project.current_pr_url && ['pr_open', 'pr_approved'].includes(project.status) && (
          <div className="rounded-xl border border-blue-500/40 p-4 stack-y-3">
            <p className="text-xs text-gray-300 flex items-center gap-1"><GitPullRequest size={13} className="text-blue-400" /> Pull request is open.</p>
            <a href={project.current_pr_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300">
              <ExternalLink size={11} /> Review the real diff on github.com
            </a>
            {isOwner && project.status === 'pr_open' && (
              <button onClick={approvePR} disabled={busy} className="w-full py-2 rounded-lg text-sm font-bold disabled:opacity-40 flex items-center justify-center gap-2" style={{ background: '#238636', color: 'white' }}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : <><ShieldCheck size={13} /> Approve</>}
              </button>
            )}
            {isOwner && project.status === 'pr_approved' && (
              <button onClick={mergePR} disabled={busy} className="w-full py-2 rounded-lg text-sm font-bold disabled:opacity-40 flex items-center justify-center gap-2" style={{ background: '#8957e5', color: 'white' }}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : <><GitBranch size={13} /> Merge</>}
              </button>
            )}
            {isPartner && <p className="text-[10px] text-gray-600">Waiting for your partner to review and merge...</p>}
          </div>
        )}

        {/* ── Merged ── */}
        {project && project.status === 'merged' && (
          <div className="rounded-xl border border-emerald-500/30 p-4">
            <p className="text-sm font-bold text-emerald-400 flex items-center gap-2"><CheckCircle size={14} /> Merged! Round {project.current_round} complete.</p>
            {project.current_pr_url && (
              <a href={project.current_pr_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 mt-1">
                <ExternalLink size={11} /> View it on github.com
              </a>
            )}
          </div>
        )}

        {log.length > 0 && (
          <div className="rounded-lg bg-gray-950 border border-gray-800 p-3 max-h-40 overflow-y-auto">
            {log.map((msg, i) => (
              <p key={i} className={`text-[10px] font-mono ${msg.startsWith('✅') ? 'text-emerald-400' : 'text-gray-400'}`}>{msg}</p>
            ))}
          </div>
        )}
        {error && <p className="text-xs text-red-400 flex items-center gap-1"><AlertCircle size={11} /> {error}</p>}

      </div>
    </div>
  );
};

export default GitHubTeamPanel;
