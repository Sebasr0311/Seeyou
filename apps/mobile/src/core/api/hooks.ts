import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/core/query/query-client';
import { useSession } from '@/features/auth/session-store';
import { api } from './api';

/** Read hooks. All queries are disabled until a session exists. */
const useAuthed = () => useSession((s) => s.status === 'signed_in');

export const useMe = () => useQuery({ queryKey: qk.me, queryFn: api.me, enabled: useAuthed() });
export const useContacts = () => useQuery({ queryKey: qk.contacts, queryFn: api.listContacts, enabled: useAuthed() });
export const useVisiblePeople = () =>
  useQuery({ queryKey: qk.visible, queryFn: api.visiblePeople, enabled: useAuthed(), refetchInterval: 60_000 });
export const useAudience = () => useQuery({ queryKey: qk.audience, queryFn: api.myAudience, enabled: useAuthed() });
export const usePlaces = () => useQuery({ queryKey: qk.places, queryFn: api.listPlaces, enabled: useAuthed() });
export const useGeofenceRequests = () =>
  useQuery({ queryKey: qk.geofenceRequests, queryFn: api.geofenceRequests, enabled: useAuthed() });
export const useActiveTrip = () =>
  useQuery({ queryKey: qk.activeTrip, queryFn: api.activeTrip, enabled: useAuthed(), refetchInterval: 30_000 });
export const useTrips = () => useQuery({ queryKey: qk.trips, queryFn: api.listTrips, enabled: useAuthed() });
export const useCircles = () => useQuery({ queryKey: qk.circles, queryFn: api.listCircles, enabled: useAuthed() });
export const useNotifications = () =>
  useQuery({ queryKey: qk.notifications, queryFn: api.notifications, enabled: useAuthed() });
export const useDevices = () => useQuery({ queryKey: qk.devices, queryFn: api.listDevices, enabled: useAuthed() });
export const useBlocked = () => useQuery({ queryKey: qk.blocked, queryFn: api.listBlocked, enabled: useAuthed() });
export const useEmergencyContacts = () =>
  useQuery({ queryKey: qk.emergency, queryFn: api.emergencyContacts, enabled: useAuthed() });

export function useHistory(day: Date) {
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return useQuery({
    queryKey: qk.history(start.toISOString()),
    queryFn: () => api.history(start, end),
    enabled: useAuthed(),
  });
}

/** Mutation helper that invalidates the given keys on success. */
export function useApiMutation<TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>,
  invalidate: readonly (readonly unknown[])[],
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await Promise.all(invalidate.map((key) => client.invalidateQueries({ queryKey: key as unknown[] })));
    },
  });
}
