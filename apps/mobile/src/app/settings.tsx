import { Linking, StyleSheet, View } from 'react-native';
import { FileText, Shield } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useMe } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { usePreferences } from '@/core/preferences/preferences-store';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Card, ListRow, Screen, Section, Segmented, Text, Toggle, toast } from '@/shared/ui';
import { ProfileError, ProfileLoading, useProfileFeedback } from '@/features/profile/feedback';
import { profileStrings } from '@/features/profile/strings';

export default function SettingsScreen() {
  const t = useStrings(profileStrings);
  const prefs = usePreferences();
  const me = useMe();
  const feedback = useProfileFeedback();
  const update = useApiMutation(api.updateSettings, [qk.me]);
  const save = (value: Parameters<typeof api.updateSettings>[0]) => {
    if (!update.isPending) update.mutate(value, { onSuccess: () => toast.success(t('saved')), onError: feedback });
  };
  return (
    <Screen title={t('settings')} nav="back" testID="settings-screen">
      <Section title={t('preferences')}>
        <Card style={styles.stack}>
          <Text variant="bodyStrong">{t('theme')}</Text>
          <Segmented
            value={prefs.theme}
            onChange={prefs.setTheme}
            testID="settings-theme"
            options={[
              { value: 'system', label: t('system') },
              { value: 'light', label: t('light') },
              { value: 'dark', label: t('dark') },
            ]}
          />
          <Text variant="bodyStrong">{t('language')}</Text>
          <Segmented
            value={prefs.language}
            onChange={prefs.setLanguage}
            testID="settings-language"
            options={[
              { value: 'system', label: t('system') },
              { value: 'es', label: t('spanish') },
              { value: 'en', label: t('english') },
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
          </Card>
        )}
      </Section>
      <Section title={t('legal')}>
        <Card>
          <ListRow
            title={t('policy')}
            icon={Shield}
            chevron
            onPress={() => void Linking.openURL('https://seeyou.app/privacy').catch(feedback)}
            divider
          />
          <ListRow
            title={t('terms')}
            icon={FileText}
            chevron
            onPress={() => void Linking.openURL('https://seeyou.app/terms').catch(feedback)}
          />
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  label: { flex: 1 },
});
