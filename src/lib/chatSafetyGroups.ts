// src/lib/chatSafetyGroups.ts
//
// Groups open coaching-chat safety alerts by learner, for ChatSafetyAlertsCard: a learner who
// tripped the check several times in one conversation is one entry, reviewed once.

export interface ChatSafetyFlag {
  id: string;
  user_id: string;
  learner_name: string | null;
  page: string | null;
  category: 'self_harm' | 'harm_to_others' | 'hate_or_discriminatory';
  excerpt: string;
  created_at: string;
  organizations: { name: string } | null;
}

export interface ChatSafetyGroup {
  userId: string;
  name: string;
  orgName: string | null;
  flags: ChatSafetyFlag[]; // oldest first
}

/** One entry per learner, newest activity first; each learner's alerts oldest first. */
export function groupByLearner(flags: ChatSafetyFlag[]): ChatSafetyGroup[] {
  const byUser = new Map<string, ChatSafetyGroup>();
  for (const f of flags) {
    const g = byUser.get(f.user_id) ?? {
      userId: f.user_id,
      name: f.learner_name || 'A learner',
      orgName: f.organizations?.name ?? null,
      flags: [],
    };
    g.flags.push(f);
    byUser.set(f.user_id, g);
  }
  const groups = [...byUser.values()];
  for (const g of groups) g.flags.sort((a, b) => a.created_at.localeCompare(b.created_at));
  groups.sort((a, b) => b.flags[b.flags.length - 1].created_at.localeCompare(a.flags[a.flags.length - 1].created_at));
  return groups;
}
