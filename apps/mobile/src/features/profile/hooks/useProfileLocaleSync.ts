import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/core/api/api';
import { useMe } from '@/core/api/hooks';
import { useLang } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';

/**
 * Keeps profiles.locale in sync with the app language so server-written
 * notifications (in-app and push) arrive in the user's language.
 */
export function useProfileLocaleSync(): void {
  const lang = useLang();
  const me = useMe();
  const client = useQueryClient();
  const inFlight = useRef<string | null>(null);
  const serverLocale = me.data?.locale;
  useEffect(() => {
    if (!serverLocale || serverLocale === lang || inFlight.current === lang) return;
    inFlight.current = lang;
    api
      .updateProfile({ locale: lang })
      .then(() => client.invalidateQueries({ queryKey: qk.me }))
      .catch(() => undefined)
      .finally(() => {
        inFlight.current = null;
      });
  }, [lang, serverLocale, client]);
}
