import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useStrings } from '@/core/i18n/i18n';
import { supabase } from '@/core/supabase/client';
import { spacing } from '@/core/theme/tokens';
import { authErrorKey, signUpErrorKey } from '@/features/auth/auth-links';
import { useSession } from '@/features/auth/session-store';
import { PasswordRules } from '@/features/auth/components/PasswordRules';
import { authStrings } from '@/features/auth/strings';
import { passwordSchema } from '@/features/auth/validation';
import { Button, EmptyState, Screen, Section, TextField, toast } from '@/shared/ui';

/** S03b — Set a new password after opening the recovery link (requires the recovery session). */
export default function ResetPassword() {
  const t = useStrings(authStrings);
  const signedIn = useSession((s) => s.status === 'signed_in');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!signedIn) {
    return (
      <Screen nav="none">
        <EmptyState
          icon={Lock}
          title={t('linkInvalid')}
          body={t('linkInvalidBody')}
          action={<Button label={t('backToSignIn')} onPress={() => router.replace('/')} />}
        />
      </Screen>
    );
  }

  const save = async () => {
    if (busy) return;
    if (!passwordSchema.safeParse(password).success) {
      setError(true);
      return;
    }
    setBusy(true);
    try {
      const { error: e } = await supabase.auth.updateUser({ password });
      if (e) {
        toast.error(t(signUpErrorKey(authErrorKey(e))));
        return;
      }
      toast.success(t('passwordUpdated'));
      router.replace('/');
    } catch {
      toast.error(t('errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen nav="none" title={t('resetTitle')} subtitle={t('resetSubtitle')} testID="reset-password-screen">
      <Section>
        <View style={{ gap: spacing.lg }}>
          <TextField
            testID="reset-password"
            label={t('newPassword')}
            icon={Lock}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              setError(false);
            }}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            error={error ? t('errPassword') : null}
            footer={<PasswordRules password={password} showErrors={error} />}
            onSubmitEditing={save}
            returnKeyType="done"
          />
          <Button testID="reset-save" label={t('savePassword')} onPress={save} loading={busy} />
        </View>
      </Section>
    </Screen>
  );
}
