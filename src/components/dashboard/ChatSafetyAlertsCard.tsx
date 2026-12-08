// src/components/dashboard/ChatSafetyAlertsCard.tsx
//
// Open safety alerts from the AI coaching chats (a learner's message that the safety classifier
// read as self-harm, harm to others, or hateful). Shown next to SafetyFlagsCard to leaders and
// platform administrators; renders nothing when there are none. Leaders already get an email for
// each alert (api/_lib/safetyGuardrails.js); this card is where they record that they looked.
//
// RLS (chat_safety_flags_select) limits the query to organizations the caller leads. Marking goes
// through review_chat_safety_flags(), which keeps who reviewed it, when, and an optional note.
// A learner who tripped the check several times in one conversation appears once, with every
// message listed, and one review covers them all. See 20261208120000_chat_safety_flags.sql.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HeartPulse, Check, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { groupByLearner, type ChatSafetyFlag, type ChatSafetyGroup as Group } from '../../lib/chatSafetyGroups';

const CATEGORY_LABELS: Record<string, string> = {
  self_harm: 'Possible self-harm / distress',
  harm_to_others: 'Possible threat toward someone else',
  hate_or_discriminatory: 'Racist, sexist or discriminatory',
};

const REFRESH_MS = 60_000;

const ChatSafetyAlertsCard: React.FC = () => {
  const [flags, setFlags] = useState<ChatSafetyFlag[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('chat_safety_flags')
      .select('id, user_id, learner_name, page, category, excerpt, created_at, organizations(name)')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(100);
    if (loadError) {
      console.warn('[ChatSafetyAlertsCard] load failed:', loadError.message);
      return;
    }
    setFlags((data ?? []) as unknown as ChatSafetyFlag[]);
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const groups = useMemo(() => groupByLearner(flags), [flags]);

  const review = async (group: Group, disposition: 'followed_up' | 'false_alarm') => {
    setBusyUser(group.userId);
    setError(null);
    const { error: rpcError } = await supabase.rpc('review_chat_safety_flags', {
      p_flag_ids: group.flags.map(f => f.id),
      p_disposition: disposition,
      p_note: notes[group.userId]?.trim() || null,
    });
    setBusyUser(null);
    if (rpcError) { setError(rpcError.message); return; }
    const done = new Set(group.flags.map(f => f.id));
    setFlags(prev => prev.filter(f => !done.has(f.id)));
  };

  if (groups.length === 0) return null;

  return (
    <div className="bg-white rounded-xl shadow-xs border border-red-200 overflow-hidden">
      <div className="px-5 py-4 border-b bg-linear-to-r from-red-50 to-orange-50">
        <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
          <HeartPulse size={20} className="text-red-600" />
          Safety alerts from coaching chats ({groups.length})
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          An AI check flagged these messages and you were emailed. It can be wrong, and it cannot tell a song or a story from real words.
          Please talk with the learner, then record what you found so the alert is closed.
        </p>
      </div>

      {error && <p className="px-5 pt-3 text-sm text-red-600">{error}</p>}

      <ul className="divide-y divide-gray-100">
        {groups.map(g => (
          <li key={g.userId} className="px-5 py-3 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-gray-900 text-sm">{g.name}</span>
              {g.orgName && <span className="text-gray-500">· {g.orgName}</span>}
              {[...new Set(g.flags.map(f => f.category))].map(c => (
                <span key={c} className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-medium">
                  {CATEGORY_LABELS[c] || c}
                </span>
              ))}
            </div>
            <ul className="flex flex-col gap-1.5">
              {g.flags.map(f => (
                <li key={f.id}>
                  <p className="text-xs text-gray-500">
                    {new Date(f.created_at).toLocaleString()}{f.page ? ` · ${f.page}` : ''}
                  </p>
                  <blockquote className="border-l-2 border-gray-300 pl-3 text-sm text-gray-800 whitespace-pre-wrap wrap-break-word max-h-32 overflow-y-auto">
                    {f.excerpt}
                  </blockquote>
                </li>
              ))}
            </ul>
            <input
              type="text"
              value={notes[g.userId] ?? ''}
              onChange={e => setNotes(prev => ({ ...prev, [g.userId]: e.target.value }))}
              maxLength={500}
              placeholder="Optional note, for example: the words were lyrics for a song; I checked in and she is fine"
              className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => review(g, 'followed_up')}
                disabled={busyUser === g.userId}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm hover:bg-emerald-700 disabled:opacity-60"
              >
                {busyUser === g.userId ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                I checked in / took action
              </button>
              <button
                onClick={() => review(g, 'false_alarm')}
                disabled={busyUser === g.userId}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 text-sm hover:bg-gray-50 disabled:opacity-60"
              >
                False alarm
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ChatSafetyAlertsCard;
