import { router, useLocalSearchParams } from 'expo-router';
import { LinkIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useStrings } from '@/core/i18n/i18n';
import { supabase } from '@/core/supabase/client';
import { useAppTheme } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { authStrings } from '@/features/auth/strings';
import { Button, EmptyState, Screen, Text, toast } from '@/shared/ui';

/**
 * Landing route for email links (sign-up confirmation, password recovery).
 * Exchanges the PKCE code for a session, then continues to the right screen.
 */
export default function AuthCallback() {
  const t = useStrings(authStrings);
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ code?: string; next?: string; error_description?: string }>();
  const [failed, setFailed] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const code = typeof params.code === 'string' ? params.code : null;
    if (!code || params.error_description) {
      setFailed(true);
      return;
    }
    supabase.auth
      .exchangeCodeForSession(code)
      .then(({ error }) => {
        if (error) return setFailed(true);
        if (params.next === 'reset') router.replace('/reset-password');
        else {
          toast.success(t('emailConfirmed'));
          router.replace('/');
        }
      })
      .catch(() => setFailed(true));
  }, [params.code, params.next, params.error_description, t]);

  if (failed) {
    return (
      <Screen nav="none" testID="auth-callback-failed">
        <EmptyState
          icon={LinkIcon}
          title={t('linkInvalid')}
          body={t('linkInvalidBody')}
          action={<Button label={t('backToSignIn')} onPress={() => router.replace('/')} />}
        />
      </Screen>
    );
  }
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.primary} />
      <Text tone="secondary">{t('verifying')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
});
