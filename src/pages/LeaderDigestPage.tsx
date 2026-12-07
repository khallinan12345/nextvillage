import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../hooks/useAuth';
import {
  GROUP_HELP,
  GROUP_ORDER,
  GROUP_TITLE,
  draftMessage,
  groupLearners,
  quietSummary,
  type DigestLearner,
  type LeaderDigest,
} from '../lib/leaderDigest';

// Who may need a nudge. Site leaders, leaders, teachers and facilitators see their own organization;
// platform administrators choose one. The database function refuses everyone else and limits each person to
// their own organization. This page only reads and drafts: nothing is sent from here.

function LearnerCard({ learner }: { learner: DigestLearner }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => draftMessage(learner));
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The text stays selectable in the box; copying by hand still works.
    }
  };

  return (
    <li className="border border-gray-200 rounded-lg p-3 bg-white">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium text-gray-900">{learner.name ?? 'Unnamed learner'}</span>
        <span className="text-xs text-gray-500">{quietSummary(learner)}</span>
      </div>

      {learner.last_session_line && (
        <p className="text-sm text-gray-700 mt-1">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">AI note, last session{learner.last_session_area ? ` (${learner.last_session_area})` : ''}</span>
          <br />
          <em>{learner.last_session_line}</em>
        </p>
      )}

      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="mt-2 text-sm font-semibold text-blue-700 hover:underline"
        aria-expanded={open}
      >
        {open ? 'Hide draft message' : 'Draft a message'}
      </button>

      {open && (
        <div className="mt-2">
          <label className="sr-only" htmlFor={`draft-${learner.name}`}>Message to {learner.name ?? 'learner'}</label>
          <textarea
            id={`draft-${learner.name}`}
            className="w-full border border-gray-300 rounded-md p-2 text-sm text-gray-900"
            rows={8}
            value={text}
            onChange={e => setText(e.target.value)}
          />
          <div className="flex items-center gap-3 mt-1">
            <button
              type="button"
              onClick={copy}
              className="px-3 py-1.5 rounded-md text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 whitespace-nowrap"
            >
              Copy message
            </button>
            <span className="text-xs text-gray-500" role="status">{copied ? 'Copied' : 'Edit it, then send it your usual way.'}</span>
          </div>
        </div>
      )}
    </li>
  );
}

export default function LeaderDigestPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'platform_administrator';
  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  const [orgId, setOrgId] = useState('');
  const [digest, setDigest] = useState<LeaderDigest | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    supabase.from('organizations').select('id, name').eq('is_listed', true).order('name')
      .then(({ data }) => {
        setOrgs((data ?? []) as { id: string; name: string }[]);
        if (data && data.length && !orgId) setOrgId((data as { id: string }[])[0].id);
      });
  }, [isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user?.id) return;
    if (isAdmin && !orgId) return;
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null);
      const { data, error: rpcError } = await supabase.rpc('get_leader_digest', { p_org: isAdmin ? orgId : null });
      if (cancelled) return;
      setLoading(false);
      if (rpcError) {
        setDigest(null);
        setError(rpcError.message.includes('not authorized')
          ? 'This page is for leaders, site leaders, teachers and facilitators of an organization.'
          : rpcError.message);
        return;
      }
      setDigest(data as LeaderDigest);
    })();
    return () => { cancelled = true; };
  }, [user?.id, isAdmin, orgId]);

  const groups = groupLearners(digest?.learners ?? []);
  const nobody = digest && GROUP_ORDER.every(g => groups[g].length === 0);

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6">
      <h1 className="text-2xl font-bold text-gray-900">Who may need a nudge</h1>
      <p className="text-sm text-gray-600 mt-1 max-w-3xl">
        Learners in your organization who have gone quiet, with a short note on what they last worked on and a draft message you can edit.
        Rain, power cuts, exams and school holidays all look like losing interest here, so use your own knowledge of each learner.
        Nothing is sent from this page. The note under a name is written by AI from the learner's own session and can be wrong;
        it is shown only to you. You see only your own organization.
      </p>

      {isAdmin && (
        <label className="block text-sm font-medium text-gray-800 mt-4">Organization
          <select className="mt-1 block border border-gray-300 rounded-md px-3 py-2 text-sm bg-white" value={orgId} onChange={e => setOrgId(e.target.value)}>
            {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
      )}

      {loading && <p className="mt-6 text-sm text-gray-500">Loading…</p>}
      {error && <p className="mt-6 text-sm text-red-700" role="alert">{error}</p>}

      {digest && !loading && (
        <>
          <h2 className="text-lg font-semibold text-gray-900 mt-6">{digest.org}</h2>
          <p className="text-sm text-gray-700 mt-1">
            {digest.counts.active_14d} of {digest.counts.learners} approved learners were active in the last 14 days.
          </p>

          {nobody && (
            <p className="mt-4 text-sm text-gray-800 bg-green-50 border border-green-200 rounded-md p-3">
              No one needs a nudge right now. Everyone who has started is either active recently or has been quiet for too long or too short a time to flag.
            </p>
          )}

          {GROUP_ORDER.map(g => groups[g].length > 0 && (
            <section key={g} className="mt-6">
              <h3 className="text-base font-semibold text-gray-900">{GROUP_TITLE[g]} ({groups[g].length})</h3>
              <p className="text-sm text-gray-600 mt-0.5 mb-2">{GROUP_HELP[g]}</p>
              <ul className="stack-y-2 space-y-2">
                {groups[g].map((l, i) => <LearnerCard key={`${g}-${l.name}-${i}`} learner={l} />)}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
