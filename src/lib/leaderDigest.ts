// src/lib/leaderDigest.ts
//
// Types and wording for the leader digest: which of a leader's learners may
// need a nudge (see supabase/migrations/20261207200000_leader_digest.sql).
//
// The drafted messages are plain templates, not AI calls. They are warm and
// carry no pressure: for children we do not use loss-based streaks or nagging.
// A leader reads, edits and sends them by hand; nothing is sent from here.

export type DigestGroup = 'slipping' | 'one_and_done' | 'not_started';

export interface DigestLearner {
  name: string | null;
  group: DigestGroup;
  active_days: number;
  days_quiet: number | null;
  last_active: string | null;
  /** One AI-written line about the last session we noted. Null when none or older than 60 days. */
  last_session_line: string | null;
  last_session_area: string | null;
  last_session_at: string | null;
}

export interface LeaderDigest {
  org: string | null;
  generated_at: string;
  counts: {
    learners: number;
    active_14d: number;
    slipping: number;
    one_and_done: number;
    not_started: number;
  };
  learners: DigestLearner[];
}

export const GROUP_ORDER: DigestGroup[] = ['slipping', 'one_and_done', 'not_started'];

export const GROUP_TITLE: Record<DigestGroup, string> = {
  slipping: 'Were coming back, then went quiet',
  one_and_done: 'Came once and have not been back',
  not_started: 'Approved but have not started',
};

export const GROUP_HELP: Record<DigestGroup, string> = {
  slipping: 'They came back at least once, then stopped for 10 to 60 days. A word from you now is most likely to bring them back.',
  one_and_done: 'One active day, then nothing for at least a week. Help them reach a second session.',
  not_started: 'Approved at least a week ago with no real activity yet. A shared computer or a login problem is common.',
};

export function groupLearners(learners: DigestLearner[]): Record<DigestGroup, DigestLearner[]> {
  const out: Record<DigestGroup, DigestLearner[]> = { slipping: [], one_and_done: [], not_started: [] };
  for (const l of learners) {
    if (out[l.group]) out[l.group].push(l);
  }
  return out;
}

export function firstName(name: string | null | undefined): string {
  const first = (name ?? '').trim().split(/\s+/)[0];
  return first || 'there';
}

/** "quiet for 19 days · 4 active days" */
export function quietSummary(l: DigestLearner): string {
  if (l.group === 'not_started') return 'No activity yet';
  const days = l.days_quiet ?? 0;
  const quiet = days === 1 ? 'quiet for 1 day' : `quiet for ${days} days`;
  const active = l.active_days === 1 ? '1 active day' : `${l.active_days} active days`;
  return `${quiet} · ${active}`;
}

/** The end of a sentence is a full stop, whatever the AI ended its line with. */
function asSentence(line: string): string {
  const t = line.trim().replace(/\s+/g, ' ');
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/**
 * A short, warm message a leader can edit and send. Uses the learner's first
 * name and, when there is one, the AI's last-session line quoted as a note
 * (not blended into a sentence, so odd phrasing cannot read badly).
 */
export function draftMessage(l: DigestLearner): string {
  const name = firstName(l.name);
  const where = l.last_session_area ? ` on ${l.last_session_area}` : '';
  const note = l.last_session_line
    ? `The last thing I saw you do${where}: ${asSentence(l.last_session_line)} `
    : '';

  switch (l.group) {
    case 'slipping':
      return (
        `Hi ${name}, I have been thinking about you and your work on nextVillage. ${note}` +
        `I would love to hear how it is going and what you would like to try next. ` +
        `If the computer, the power or your week got in the way, just tell me and we will find a way. ` +
        `Even ten minutes this week is a good start.`
      );
    case 'one_and_done':
      return (
        `Hi ${name}, thank you for trying nextVillage. ${note}` +
        `I would love for you to come back for a second session. It gets easier and more fun once you know how it works. ` +
        `If anything was confusing, tell me and I will help you.`
      );
    default:
      return (
        `Hi ${name}, welcome to nextVillage! Have you had a chance to sit at a computer and try it yet? ` +
        `If you could not log in, or the computer is hard to get, tell me and I will help. ` +
        `We can do your first session together.`
      );
  }
}
