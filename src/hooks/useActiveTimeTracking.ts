// src/hooks/useActiveTimeTracking.ts
//
// Real active-time tracking, replacing the page_exit seconds_on_page estimate
// in usePageTracking.ts (which only stopped counting on navigation, so a tab
// left open and walked away from racked up hours of fake "time on page" —
// see the usage_heartbeats migration for the numbers that showed this).
//
// Sends a heartbeat to usage_heartbeats roughly every 30 seconds, but only
// while the tab is visible AND the learner has touched the mouse, keyboard,
// or screen in the last 60 seconds. A closed laptop, a backgrounded tab, or
// simply walking away stops heartbeats immediately — there is no "exit"
// event to miss. active_seconds() on the database turns consecutive
// heartbeats into real active-time by only counting gaps short enough to
// mean "still here".

import { useEffect, useRef } from 'react';
import { supabase } from '../lib/supabaseClient';

const HEARTBEAT_INTERVAL_MS = 30_000;
const IDLE_CUTOFF_MS = 60_000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'] as const;

export const useActiveTimeTracking = (userId: string | null) => {
  const lastActivityAt = useRef<number>(Date.now());

  useEffect(() => {
    const markActive = () => { lastActivityAt.current = Date.now(); };
    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, markActive, { passive: true }));
    return () => {
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, markActive));
    };
  }, []);

  useEffect(() => {
    if (!userId) return;

    const sendHeartbeatIfActive = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastActivityAt.current > IDLE_CUTOFF_MS) return;
      supabase.from('usage_heartbeats').insert({
        user_id: userId,
        page: window.location.pathname,
      }).then(() => {}, () => {}); // fire-and-forget, never surface to the learner
    };

    const timer = setInterval(sendHeartbeatIfActive, HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [userId]);
};
