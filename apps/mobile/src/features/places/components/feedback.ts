import { useStrings } from '@/core/i18n/i18n';
import { toAppError } from '@/core/supabase/rpc';
import { toast } from '@/shared/ui';
import { placesStrings } from '../strings';

export function useActionError() {
  const t = useStrings(placesStrings);
  return (error: unknown) => {
    const code = toAppError(error).code;
    const key =
      code === 'network'
        ? 'errorNetwork'
        : code === 'not_authenticated' || code === 'device_revoked'
          ? 'errorAuth'
          : code === 'not_allowed'
            ? 'errorPermission'
            : code === 'not_found'
              ? 'errorMissing'
              : code === 'invalid_input' || code === 'invitation_invalid'
                ? 'errorInput'
                : code === 'rate_limited'
                  ? 'errorRate'
                  : code === 'not_connected'
                    ? 'errorContact'
                    : 'errorUnknown';
    toast.error(t(key));
  };
}
