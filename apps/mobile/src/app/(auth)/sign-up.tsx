import { router } from 'expo-router';
import { Check, Lock, Mail, MailCheck, UserRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { env } from '@/core/config/env';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { supabase } from '@/core/supabase/client';
import { authErrorKey, signUpErrorKey, authRedirect } from '@/features/auth/auth-links';
import { PasswordRules } from '@/features/auth/components/PasswordRules';
import { authStrings } from '@/features/auth/strings';
import { fieldErrors, passwordSchema, signUpSchema } from '@/features/auth/validation';
import { Button, EmptyState, haptic, Screen, Section, Text, TextField, toast } from '@/shared/ui';

/** Supabase allows one confirmation email per address per minute. */
const RESEND_COOLDOWN_S = 60;

function Check1({
  checked,
  onToggle,
  label,
  error,
  testID,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
  error?: boolean;
  testID: string;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => {
        haptic('selection');
        onToggle();
      }}
      style={styles.check}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: error ? colors.danger : checked ? colors.primary : colors.border,
            backgroundColor: checked ? colors.primary : 'transparent',
          },
        ]}
      >
        {checked ? <Check size={16} color="#fff" strokeWidth={3} /> : null}
      </View>
      <Text variant="callout" style={{ flex: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** S02 — Registration with explicit age + terms confirmation. */
export default function SignUp() {
  const t = useStrings(authStrings);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<string, true>>>({});
  const [busy, setBusy] = useState(false);
  /** Set once the confirmation email is sent: the form is replaced so it can't be resubmitted. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const resend = async () => {
    if (!sentTo || cooldown > 0 || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: sentTo,
        options: { emailRedirectTo: authRedirect('home') },
      });
      if (error) toast.error(t(signUpErrorKey(authErrorKey(error))));
      else toast.success(t('resent'));
      setCooldown(RESEND_COOLDOWN_S);
    } catch {
      toast.error(t('errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  /** Fixing a field clears its error right away instead of waiting for the next submit. */
  const clear = (field: string) =>
    setErrors((e) => {
      if (!e[field]) return e;
      const { [field]: _, ...rest } = e;
      return rest;
    });

  const submit = async () => {
    if (!env.isConfigured) return toast.error(t('errNotConfigured'));
    const input = { name, email, password, adult, terms };
    const errs = fieldErrors(signUpSchema, input);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const data = signUpSchema.parse(input);
    if (busy) return;
    setBusy(true);
    try {
      const { data: res, error } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          data: { display_name: data.name, consent_version: env.policyVersion },
          emailRedirectTo: authRedirect('home'),
        },
      });
      // Never reveal whether the email is already registered.
      if (error) toast.error(t(signUpErrorKey(authErrorKey(error))));
      else if (!res.session) {
        setSentTo(data.email);
        setCooldown(RESEND_COOLDOWN_S);
      }
    } catch {
      toast.error(t('errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <Screen nav="back" testID="signup-check-email">
        <EmptyState
          icon={MailCheck}
          title={t('checkEmailTitle')}
          body={t('checkEmailBody', { email: sentTo })}
          action={
            <View style={{ gap: spacing.md }}>
              <Button
                testID="signup-go-sign-in"
                label={t('backToSignIn')}
                onPress={() => router.replace({ pathname: '/(auth)/sign-in', params: { email: sentTo } })}
              />
              <Button
                testID="signup-resend"
                variant="ghost"
                label={cooldown > 0 ? t('resendIn', { seconds: cooldown }) : t('resend')}
                disabled={cooldown > 0}
                loading={busy}
                onPress={resend}
              />
            </View>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen nav="back" title={t('signUpTitle')} subtitle={t('signUpSubtitle')}>
      <Section>
        <View style={{ gap: spacing.lg }}>
          <TextField
            testID="signup-name"
            label={t('name')}
            placeholder={t('namePlaceholder')}
            icon={UserRound}
            value={name}
            onChangeText={(v) => {
              setName(v);
              clear('name');
            }}
            maxLength={40}
            autoComplete="name"
            error={errors.name ? t('errName') : null}
          />
          <TextField
            testID="signup-email"
            label={t('email')}
            icon={Mail}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              clear('email');
            }}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            error={errors.email ? t('errEmail') : null}
          />
          <TextField
            testID="signup-password"
            label={t('password')}
            icon={Lock}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              if (passwordSchema.safeParse(v).success) clear('password');
            }}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            error={errors.password ? t('errPassword') : null}
            footer={<PasswordRules password={password} showErrors={!!errors.password} />}
          />
          <View style={{ gap: spacing.md }}>
            <Check1
              testID="signup-adult"
              checked={adult}
              onToggle={() => {
                setAdult((v) => !v);
                clear('adult');
              }}
              label={t('ageConfirm')}
              error={!!errors.adult}
            />
            <Check1
              testID="signup-terms"
              checked={terms}
              onToggle={() => {
                setTerms((v) => !v);
                clear('terms');
              }}
              label={t('termsConfirm')}
              error={!!errors.terms}
            />
            {errors.adult || errors.terms ? (
              <Text variant="caption" tone="danger">
                {t('errConsent')}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: spacing.lg }}>
              {env.termsUrl ? (
                <Text variant="caption" tone="accent" onPress={() => void Linking.openURL(env.termsUrl)}>
                  {t('terms')}
                </Text>
              ) : null}
              {env.privacyUrl ? (
                <Text variant="caption" tone="accent" onPress={() => void Linking.openURL(env.privacyUrl)}>
                  {t('privacy')}
                </Text>
              ) : null}
            </View>
          </View>
          <Button testID="signup-submit" label={t('signUp')} onPress={submit} loading={busy} />
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  box: {
    width: 26,
    height: 26,
    borderRadius: radius.sm - 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
