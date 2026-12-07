import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';

/**
 * Avatars live in a private bucket; RLS only lets connected users read them.
 * Short-lived signed URLs (1 h) are cached by React Query for 50 min.
 */
export function useAvatarUrl(path: string | null): string | null {
  const { data } = useQuery({
    queryKey: ['avatar-url', path],
    enabled: !!path,
    staleTime: 50 * 60_000,
    gcTime: 60 * 60_000,
    queryFn: async () => {
      const { data: signed, error } = await supabase.storage.from('avatars').createSignedUrl(path!, 3600);
      if (error) return null;
      return signed.signedUrl;
    },
  });
  return data ?? null;
}
