import { QueryClient } from '@tanstack/react-query';
import { AppError } from '@/core/supabase/rpc';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: (count, err) => {
        // Never retry auth/permission errors (spec §20).
        if (
          err instanceof AppError &&
          ['not_authenticated', 'not_allowed', 'not_found', 'invalid_input'].includes(err.code)
        ) {
          return false;
        }
        return count < 2;
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000) + Math.random() * 300,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: 0 },
  },
});

/** Centralised query keys: one place to invalidate after mutations or realtime events. */
export const qk = {
  me: ['me'] as const,
  contacts: ['contacts'] as const,
  visible: ['visible-people'] as const,
  audience: ['audience'] as const,
  places: ['places'] as const,
  geofenceRequests: ['geofence-requests'] as const,
  activeTrip: ['active-trip'] as const,
  trips: ['trips'] as const,
  history: (day: string) => ['history', day] as const,
  circles: ['circles'] as const,
  notifications: ['notifications'] as const,
  devices: ['devices'] as const,
  blocked: ['blocked'] as const,
  emergency: ['emergency-contacts'] as const,
  sos: (id: string) => ['sos', id] as const,
  activeSos: ['sos', 'active'] as const,
};
