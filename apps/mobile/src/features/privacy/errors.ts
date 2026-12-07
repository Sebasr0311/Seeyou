import { useStrings } from '@/core/i18n/i18n';
import { toAppError } from '@/core/supabase/rpc';
import { toast } from '@/shared/ui';
import { privacyStrings } from './strings';

export function usePrivacyError() {
  const t = useStrings(privacyStrings);
  return (error: unknown) => {
    const code = toAppError(error).code;
    const key =
      code === 'network'
        ? 'networkError'
        : code === 'not_authenticated' || code === 'device_revoked'
          ? 'authError'
          : code === 'not_allowed' || code === 'not_connected'
            ? 'permissionError'
            : code === 'not_found'
              ? 'missingError'
              : code === 'rate_limited'
                ? 'limitedError'
                : code === 'invalid_input'
                  ? 'invalidError'
                  : 'unknownError';
    toast.error(t(key));
  };
}
