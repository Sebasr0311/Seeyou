import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { extractInviteCode } from '@/shared/domain/format';

/**
 * An invitation link opened before the user can accept it (signed out or still in
 * onboarding) would otherwise be dropped by the route guards. Keep the code in
 * memory and open the join screen as soon as the app is ready for it.
 */
export function usePendingInvite(ready: boolean) {
  const url = Linking.useURL();
  const pending = useRef<string | null>(null);

  useEffect(() => {
    // When ready, Expo Router opens /join/[code] by itself.
    if (!url || ready || !/[/:]join[/?]/.test(url)) return;
    pending.current = extractInviteCode(url);
  }, [url, ready]);

  useEffect(() => {
    if (!ready || !pending.current) return;
    const code = pending.current;
    pending.current = null;
    // Let the protected stack mount before pushing onto it.
    const id = setTimeout(() => router.push({ pathname: '/join/[code]', params: { code } }), 300);
    return () => clearTimeout(id);
  }, [ready]);
}
