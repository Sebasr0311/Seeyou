import { router, useLocalSearchParams } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { env } from '@/core/config/env';
import { useStrings } from '@/core/i18n/i18n';
import { spacing } from '@/core/theme/tokens';
import { supabase } from '@/core/supabase/client';
import { authErrorKey, authRedirect } from '@/features/auth/auth-links';
import { authStrings } from '@/features/auth/strings';
import { emailSchema, fieldErrors, signInSchema } from '@/features/auth/validation';
import { Button, Screen, Section, TextField, toast } from '@/shared/ui';

/** S02/S03 — Sign in + non-enumerating password recovery. */
export default function SignIn() {
  const t = useStrings(authStrings);
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<string, true>>>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!env.isConfigured) return toast.error(t('errNotConfigured'));
    const errs = fieldErrors(signInSchema, { email, password });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      // Same message for unknown email and wrong password (no account enumeration).
      if (error) toast.error(t(authErrorKey(error)));
    } catch {
      toast.error(t('errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (!env.isConfigured) return toast.error(t('errNotConfigured'));
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setErrors({ email: true });
      return;
    }
    setErrors({});
    // The reply never reveals whether the account exists.
    await supabase.auth
      .resetPasswordForEmail(parsed.data, { redirectTo: authRedirect('reset') })
      .catch(() => undefined);
    toast.info(t('resetSent'));
  };

  return (
    <Screen nav="back" title={t('signInTitle')} subtitle={t('signInSubtitle')}>
      <Section>
        <View style={{ gap: spacing.lg }}>
          <TextField
            testID="signin-email"
            label={t('email')}
            icon={Mail}
            value={email}
            onChangeText={setEmail}
            autoCorrect={false}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            error={errors.email ? t('errEmail') : null}
          />
          <TextField
            testID="signin-password"
            label={t('password')}
            icon={Lock}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            onSubmitEditing={submit}
            returnKeyType="go"
          />
          <Button testID="signin-submit" label={t('signIn')} onPress={submit} loading={busy} />
          <Button label={t('forgot')} variant="ghost" size="md" onPress={forgot} />
          <Button
            label={t('getStarted')}
            variant="secondary"
            size="md"
            onPress={() => router.replace('/(auth)/sign-up')}
          />
        </View>
      </Section>
    </Screen>
  );
}
