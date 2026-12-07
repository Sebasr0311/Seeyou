import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import type { ProjectedLocation, VisiblePerson } from '@/core/api/types';
import { qk } from '@/core/query/query-client';
import { supabase } from '@/core/supabase/client';
import { useSession } from '@/features/auth/session-store';

interface LocationEvent {
  owner_id: string;
  location: ProjectedLocation;
}

/** Applies a pushed projection to the cache, discarding stale/out-of-order versions. */
export function applyLocationEvent(list: VisiblePerson[] | undefined, e: LocationEvent): VisiblePerson[] | undefined {
  if (!list) return list;
  let found = false;
  const next = list.map((p) => {
    if (p.id !== e.owner_id) return p;
    found = true;
    const prev = p.location;
    if (prev) {
      const older = new Date(e.location.observed_at).getTime() < new Date(prev.observed_at).getTime();
      if (e.location.epoch < prev.epoch || (e.location.epoch === prev.epoch && older)) return p;
    }
    return { ...p, location: e.location };
  });
  return found ? next : list;
}

export function applyRevocation(list: VisiblePerson[] | undefined, ownerId: string) {
  return list?.filter((p) => p.id !== ownerId);
}

/**
 * Private per-user broadcast channel (`user:<uid>`). Authorization is enforced by
 * RLS on realtime.messages and re-checked by the server at send time. Realtime is
 * an accelerator, never the source of truth: on (re)connect we refetch snapshots.
 */
export function useRealtimeSync() {
  const userId = useSession((s) => s.userId);
  const accessToken = useSession((s) => s.session?.access_token);
  const client = useQueryClient();

  useEffect(() => {
    if (!userId || !accessToken) return;
    let disposed = false;
    void supabase.realtime.setAuth(accessToken);

    const channel = supabase.channel(`user:${userId}`, { config: { private: true } });
    channel
      .on('broadcast', { event: 'location' }, ({ payload }) => {
        const e = payload as LocationEvent;
        let unknown = false;
        client.setQueryData<VisiblePerson[]>(qk.visible, (list) => {
          const next = applyLocationEvent(list, e);
          if (next === list && !list?.some((p) => p.id === e.owner_id)) unknown = true;
          return next;
        });
        if (unknown) void client.invalidateQueries({ queryKey: qk.visible });
      })
      .on('broadcast', { event: 'revoked' }, ({ payload }) => {
        const ownerId = (payload as { owner_id: string }).owner_id;
        // Purge immediately (spec §17): the marker disappears before any refetch.
        client.setQueryData<VisiblePerson[]>(qk.visible, (list) => applyRevocation(list, ownerId));
        void client.invalidateQueries({ queryKey: qk.contacts });
      })
      .on('broadcast', { event: 'notification' }, () => {
        void client.invalidateQueries({ queryKey: qk.notifications });
        void client.invalidateQueries({ queryKey: qk.geofenceRequests });
        void client.invalidateQueries({ queryKey: qk.contacts });
        void client.invalidateQueries({ queryKey: qk.visible });
      })
      .subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') void client.invalidateQueries({ queryKey: qk.visible });
      });

    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void client.invalidateQueries({ queryKey: qk.visible });
    });

    return () => {
      disposed = true;
      appSub.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId, accessToken, client]);
}
