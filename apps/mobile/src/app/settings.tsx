import { Linking, StyleSheet, useColorScheme, View } from 'react-native';
import { FileText, Shield } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { env } from '@/core/config/env';
import { useApiMutation, useMe } from '@/core/api/hooks';
import { resolveLanguage, useStrings } from '@/core/i18n/i18n';
import { usePreferences } from '@/core/preferences/preferences-store';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Card, ChoiceList, ListRow, Screen, Section, Segmented, Text, Toggle, toast } from '@/shared/ui';
import { ProfileError, ProfileLoading, useProfileFeedback } from '@/features/profile/feedback';
import { profileStrings } from '@/features/profile/strings';

export default function SettingsScreen() {
  const t = useStrings(profileStrings);
  const prefs = usePreferences();
  const me = useMe();
  const feedback = useProfileFeedback();
  const update = useApiMutation(api.updateSettings, [qk.me]);
  const systemScheme = useColorScheme();
  // Language names are always shown in their own language so anyone can find theirs.
  const languageName = { es: 'Español', en: 'English' } as const;
  const save = (value: Parameters<typeof api.updateSettings>[0]) => {
    if (!update.isPending) update.mutate(value, { onSuccess: () => toast.success(t('saved')), onError: feedback });
  };
  return (
    <Screen title={t('settings')} nav="back" testID="settings-screen">
      <Section title={t('preferences')} style={styles.cards}>
        <Card style={styles.stack}>
          <Text variant="bodyStrong">{t('theme')}</Text>
          <ChoiceList
            value={prefs.theme}
            onChange={prefs.setTheme}
            testID="settings-theme"
            accessibilityLabel={t('theme')}
            options={[
              {
                value: 'system',
                label: t('system'),
                description: t('sameAsPhone', { value: systemScheme === 'dark' ? t('dark') : t('light') }),
              },
              { value: 'light', label: t('light') },
              { value: 'dark', label: t('dark') },
            ]}
          />
        </Card>
        <Card style={styles.stack}>
          <Text variant="bodyStrong">{t('language')}</Text>
          <ChoiceList
            value={prefs.language}
            onChange={prefs.setLanguage}
            testID="settings-language"
            accessibilityLabel={t('language')}
            options={[
              {
                value: 'system',
                label: t('system'),
                description: t('sameAsPhone', { value: languageName[resolveLanguage('system')] }),
              },
              { value: 'es', label: languageName.es },
              { value: 'en', label: languageName.en },
            ]}
          />
        </Card>
      </Section>
      <Section>
        {me.isPending ? (
          <ProfileLoading />
        ) : me.isError || !me.data ? (
          <ProfileError retry={() => void me.refetch()} />
        ) : (
          <Card style={styles.stack}>
            <Text variant="bodyStrong">{t('units')}</Text>
            <Segmented
              value={me.data.settings.units}
              onChange={(units) => save({ units })}
              testID="settings-units"
              options={[
                { value: 'metric', label: t('metric') },
                { value: 'imperial', label: t('imperial') },
              ]}
            />
            <View style={styles.row}>
              <Text style={styles.label} variant="bodyStrong">
                {t('history')}
              </Text>
              <Toggle
                value={me.data.settings.history_enabled}
                onChange={(history_enabled) => save({ history_enabled })}
                disabled={update.isPending}
                accessibilityLabel={t('history')}
                testID="settings-history"
              />
            </View>
            <Text variant="footnote" tone="secondary">
              {t('historyHelp')}
            </Text>
            {me.data.settings.history_enabled ? (
              <>
                <Text variant="bodyStrong">{t('retention')}</Text>
                <Segmented
                  value={String(me.data.settings.retention_days) as '1' | '7' | '30'}
                  onChange={(days) => save({ retention_days: days === '1' ? 1 : days === '7' ? 7 : 30 })}
                  testID="settings-retention"
                  options={[
                    { value: '1', label: t('day') },
                    { value: '7', label: t('week') },
                    { value: '30', label: t('month') },
                  ]}
                />
              </>
            ) : null}
          </Card>
        )}
      </Section>
      {env.privacyUrl || env.termsUrl ? (
        <Section title={t('legal')}>
          <Card>
            {env.privacyUrl ? (
              <ListRow
                title={t('policy')}
                icon={Shield}
                chevron
                onPress={() => void Linking.openURL(env.privacyUrl).catch(feedback)}
                divider={!!env.termsUrl}
              />
            ) : null}
            {env.termsUrl ? (
              <ListRow
                title={t('terms')}
                icon={FileText}
                chevron
                onPress={() => void Linking.openURL(env.termsUrl).catch(feedback)}
              />
            ) : null}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  cards: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  label: { flex: 1 },
});
