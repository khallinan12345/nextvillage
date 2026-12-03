import { useEffect, useState } from 'react';
import { useAuth } from './useAuth';
import { supabase } from '../lib/supabaseClient';
import { isOpenMindAfricaMember } from '../lib/openMindAfricaScope';

// Lets components turn off defaults Open Mind Africa doesn't need (Nigerian
// Pidgin translation/coaching, voice output on by default) without each
// querying profiles independently. Mirrors useIsBackToBasicsMember.
export function useIsOpenMindAfricaMember(): boolean {
  const { user } = useAuth();
  const [isMember, setIsMember] = useState(false);

  useEffect(() => {
    if (!user?.id) { setIsMember(false); return; }
    supabase
      .from('profiles')
      .select('organization_id, join_code_used')
      .eq('id', user.id)
      .single()
      .then(({ data }) => setIsMember(isOpenMindAfricaMember(data?.organization_id, data?.join_code_used)))
      .catch(() => setIsMember(false));
  }, [user?.id]);

  return isMember;
}
