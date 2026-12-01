// src/lib/apiAuthFetch.ts
//
// Attaches the signed-in user's access token to every fetch() aimed at our
// own /api/* routes, so each route can verify who is calling
// (api/_lib/requireUser.js) without every one of the ~40 call sites having
// to remember to add the header. Installed once, first thing, in main.tsx.
//
// Only same-origin /api/ requests get the header attached, and only when
// the caller hasn't already set one (e.g. src/lib/authHeaders.ts callers).
// Requests to Anthropic, etc. pass through completely unchanged.
//
// Also watches for a dead access token: a 401 from our own /api/* routes or
// from Supabase's REST/RPC endpoint (supabase-js makes those through this
// same global fetch) means the session itself is invalid or expired --
// nothing else in the app reacts to that today, so every subsequent query
// just fails to the console (see the Financial Literacy session-expiry
// report). PostgREST only returns 401 for a bad/expired JWT, never for an
// RLS denial on a valid one, so this is a safe, narrow signal -- not a
// generic "any 401 means sign out" rule.

import { supabase, supabaseUrl } from './supabaseClient';

function isOwnApi(input: RequestInfo | URL): boolean {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin && url.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

function isSupabaseRest(input: RequestInfo | URL): boolean {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  return raw.startsWith(`${supabaseUrl}/rest/v1/`);
}

let handlingStaleSession = false;

async function handleStaleSession(): Promise<void> {
  if (handlingStaleSession || window.location.pathname === '/login') return;
  handlingStaleSession = true;
  try { await supabase.auth.signOut(); } catch (e) { console.warn('[apiAuthFetch] sign-out on stale session failed', e); }
  try { window.location.href = '/login?session_expired=1'; } catch (e) { console.warn('[apiAuthFetch] redirect on stale session failed', e); }
}

export function installApiAuthFetch(): void {
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const ownApi = isOwnApi(input);
    const supabaseRest = !ownApi && isSupabaseRest(input);

    if (!ownApi && !supabaseRest) return originalFetch(input, init);

    let headers = init?.headers;
    if (ownApi) {
      headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      if (!headers.has('Authorization')) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) headers.set('Authorization', `Bearer ${session.access_token}`);
      }
    }

    const response = await originalFetch(input, headers ? { ...init, headers } : init);
    if (response.status === 401) void handleStaleSession();
    return response;
  };
}
