// src/lib/postLoginRedirect.ts
//
// Where to send someone right after they sign in: learners (student/learner)
// go straight to their Dashboard instead of the general Home page; every
// other role keeps landing on Home, same as before.

import { supabase } from './supabaseClient';

export async function postLoginPath(userId: string): Promise<string> {
  const { data } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle();
  return ['student', 'learner'].includes(data?.role ?? '') ? '/dashboard' : '/home';
}
