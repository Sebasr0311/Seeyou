import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { queryClient } from '@/core/query/query-client';
import { supabase } from '@/core/supabase/client';

type Status = 'loading' | 'signed_out' | 'signed_in';

interface SessionState {
  status: Status;
  session: Session | null;
  userId: string | null;
  init: () => () => void;
}

export const useSession = create<SessionState>((set, get) => ({
  status: 'loading',
  session: null,
  userId: null,
  init: () => {
    supabase.auth
      .getSession()
      .then(({ data }) =>
        set({
          session: data.session,
          userId: data.session?.user.id ?? null,
          status: data.session ? 'signed_in' : 'signed_out',
        }),
      )
      .catch(() => set({ status: 'signed_out', session: null, userId: null }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const userId = session?.user.id ?? null;
      // Cached queries are not keyed by user: never let one account's data render for another.
      if (userId !== get().userId) queryClient.clear();
      set({ session, userId, status: session ? 'signed_in' : 'signed_out' });
    });
    return () => data.subscription.unsubscribe();
  },
}));
