import { CloudOff } from 'lucide-react-native';
import { useStrings } from '@/core/i18n/i18n';
import { toAppError, type AppErrorCode } from '@/core/supabase/rpc';
import { Button, EmptyState, Skeleton, toast } from '@/shared/ui';
import { profileStrings } from './strings';

const errorKeys: Record<AppErrorCode, keyof typeof profileStrings.en> = {
  network: 'network',
  not_authenticated: 'authError',
  not_allowed: 'denied',
  rate_limited: 'rateLimited',
  not_found: 'missing',
  invitation_invalid: 'invalid',
  invalid_input: 'invalid',
  not_connected: 'disconnected',
  device_revoked: 'revoked',
  unknown: 'failed',
};

export function useProfileFeedback() {
  const t = useStrings(profileStrings);
  return (error: unknown) => toast.error(t(errorKeys[toAppError(error).code]));
}

export function ProfileLoading() {
  return (
    <>
      <Skeleton height={130} />
      <Skeleton height={64} style={{ marginTop: 16 }} />
    </>
  );
}

export function ProfileError({ retry }: { retry: () => void }) {
  const t = useStrings(profileStrings);
  return (
    <EmptyState
      icon={CloudOff}
      title={t('loadError')}
      body={t('loadBody')}
      action={<Button label={t('retry')} onPress={retry} testID="profile-retry" />}
    />
  );
}
