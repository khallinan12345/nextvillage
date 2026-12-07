// src/hooks/useUpdateProfileOnLeave.ts
//
// Runs the shared learner-profile update for learners who never press
// "finish". Before this, the profile only updated when a learner completed or
// saved a session, so anyone who left mid-conversation was never assessed:
// the same group as the one-and-done drop.
//
// It calls onLeave() when:
//   - the learner has gone quiet for a few minutes (tab left open)
//   - the tab is hidden (switched away, or about to close)
//   - the page is left (navigating to another page in the app, or closing)
// and only once the learner has written enough to judge (the same minimum the
// update step enforces). onLeave is expected to call updateLearnerProfile,
// which skips a conversation state it has already assessed, so these triggers
// and the page's own finish button never double-count.
//
// A closed tab can cut the request off, so closing is best effort. In-app
// navigation and a tab left open are reliable.

import { useEffect, useRef } from 'react';
import { learnerMessages, MIN_LEARNER_MESSAGES, type SessionMessage } from '../lib/learnerProfile';

/** How long without a new learner message counts as having left. */
export const IDLE_MS = 4 * 60_000;

interface Options {
  /** False until the learner is known (e.g. no user yet). */
  enabled: boolean;
  /** The current conversation. Only the learner's messages are counted. */
  messages: SessionMessage[];
  /** Called when the learner appears to have left. May be called more than once. */
  onLeave: () => void;
  idleMs?: number;
}

export function useUpdateProfileOnLeave({ enabled, messages, onLeave, idleMs = IDLE_MS }: Options): void {
  const count = learnerMessages(messages).length;

  // Latest values for handlers that are installed once.
  const enabledRef = useRef(enabled);
  const countRef = useRef(count);
  const onLeaveRef = useRef(onLeave);
  enabledRef.current = enabled;
  countRef.current = count;
  onLeaveRef.current = onLeave;

  const fire = () => {
    if (!enabledRef.current || countRef.current < MIN_LEARNER_MESSAGES) return;
    try {
      onLeaveRef.current();
    } catch {
      // A profile update must never affect the learner's page.
    }
  };

  // Idle timer: restarts every time the learner writes something.
  useEffect(() => {
    if (!enabled || count < MIN_LEARNER_MESSAGES) return;
    const timer = setTimeout(fire, idleMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, count, idleMs]);

  // Tab hidden, page closing, or the component leaving the screen.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') fire();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', fire);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', fire);
      fire(); // navigating to another page in the app
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
