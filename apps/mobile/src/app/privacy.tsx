import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ShieldCheck, Pause, ShieldOff } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useAudience, useMe } from '@/core/api/hooks';
import { localeTag, useLang, useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Avatar, Badge, Button, Card, EmptyState, ListRow, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';
import { privacyStrings } from '@/features/privacy/strings';
import { usePrivacyError } from '@/features/privacy/errors';
import type { AudienceEntry } from '@/core/api/types';

export default function PrivacyScreen() {
  const t = useStrings(privacyStrings);
  const lang = useLang();
  const audience = useAudience();
  const me = useMe();
  const showError = usePrivacyError();
  const revoke = useApiMutation(api.revokeGrant, [qk.audience, qk.contacts]);
  const stop = (entry: AudienceEntry) =>
    Alert.alert(t('stopTitle'), t('stopBody', { name: entry.display_name }), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('stop'),
        style: 'destructive',
        onPress: () =>
          revoke.mutate(entry.viewer_id, {
            onSuccess: () => toast.success(t('stopped')),
            onError: showError,
          }),
      },
    ]);
  const failed = audience.isError || me.isError;
  return (
    <Screen nav="back" title={t('privacy')} subtitle={t('privacyIntro')} scroll={false} testID="privacy-screen">
      <FlatList
        data={failed ? [] : (audience.data ?? [])}
        keyExtractor={(item) => item.viewer_id}
        contentContainerStyle={styles.list}
        refreshing={audience.isRefetching || me.isRefetching}
        onRefresh={() => {
          void audience.refetch();
          void me.refetch();
        }}
        ListHeaderComponent={
          <Section>
            <Card tone="primary">
              <Text tone="secondary">{t('sharingInfo')}</Text>
            </Card>
            {me.data?.settings.sharing_paused ? (
              <Card style={styles.banner}>
                <ListRow icon={Pause} title={t('paused')} subtitle={t('pauseInfo')} />
              </Card>
            ) : null}
          </Section>
        }
        ListEmptyComponent={
          audience.isPending || me.isPending ? (
            <Section>
              <Skeleton height={170} />
            </Section>
          ) : failed ? (
            <EmptyState
              icon={ShieldOff}
              title={t('errorTitle')}
              body={t('errorBody')}
              action={
                <Button
                  label={t('retry')}
                  testID="privacy-retry"
                  onPress={() => {
                    void audience.refetch();
                    void me.refetch();
                  }}
                />
              }
            />
          ) : (
            <EmptyState icon={ShieldCheck} title={t('emptyAudience')} body={t('emptyAudienceBody')} />
          )
        }
        renderItem={({ item }) => (
          <Section>
            <Card style={styles.card}>
              <ListRow
                title={item.display_name}
                leading={<Avatar name={item.display_name} hue={item.avatar_hue} path={item.avatar_path} />}
                trailing={<Badge label={t(item.scope)} tone="primary" />}
              />
              <View style={styles.chips}>
                {(['speed', 'activity', 'battery', 'eta'] as const)
                  .filter((key) => item[key])
                  .map((key) => (
                    <Badge key={key} label={t(key)} />
                  ))}
              </View>
              <Text variant="footnote" tone="secondary">
                {item.expires_at
                  ? t('until', {
                      time: new Date(item.expires_at).toLocaleTimeString(localeTag(lang), {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    })
                  : t('indefinitely')}
              </Text>
              <View style={styles.actions}>
                <Button
                  label={t('change')}
                  variant="secondary"
                  size="md"
                  style={styles.action}
                  testID={`grant-change-${item.viewer_id}`}
                  onPress={() => router.push({ pathname: '/share/[id]', params: { id: item.viewer_id } })}
                />
                <Button
                  label={t('stopShort')}
                  variant="dangerSoft"
                  size="md"
                  style={styles.action}
                  disabled={revoke.isPending}
                  testID={`grant-stop-${item.viewer_id}`}
                  onPress={() => stop(item)}
                />
              </View>
            </Card>
          </Section>
        )}
      />
    </Screen>
  );
}
const styles = StyleSheet.create({
  list: { paddingBottom: spacing.huge },
  card: { gap: spacing.md },
  banner: { marginTop: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
});
