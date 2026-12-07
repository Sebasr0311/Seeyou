import { Alert, FlatList, StyleSheet } from 'react-native';
import { Laptop, Smartphone, ShieldOff } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useDevices, useMe } from '@/core/api/hooks';
import { useLang, useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { readDeviceState } from '@/features/location/data/device-registry';
import { deviceLabel } from '@/features/privacy/device-label';
import { formatRelativeTime } from '@/shared/domain/format';
import { useNow } from '@/shared/hooks/useNow';
import { Badge, Button, Card, EmptyState, ListRow, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';
import { privacyStrings } from '@/features/privacy/strings';
import { usePrivacyError } from '@/features/privacy/errors';

export default function DevicesScreen() {
  const t = useStrings(privacyStrings);
  const lang = useLang();
  const devices = useDevices();
  const me = useMe();
  const showError = usePrivacyError();
  const now = useNow(30_000);
  const currentId = me.data ? readDeviceState(me.data.id)?.deviceId : undefined;
  const source = useApiMutation(api.setLocationSource, [qk.devices, qk.me]);
  const revoke = useApiMutation(api.revokeDevice, [qk.devices, qk.me]);
  const failed = devices.isError || me.isError;
  const confirmRevoke = (id: string) =>
    Alert.alert(t('revokeTitle'), t('revokeBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('revoke'),
        style: 'destructive',
        onPress: () => revoke.mutate(id, { onSuccess: () => toast.success(t('revoked')), onError: showError }),
      },
    ]);
  return (
    <Screen nav="back" title={t('devices')} scroll={false} testID="devices-screen">
      <FlatList
        data={failed ? [] : (devices.data ?? [])}
        keyExtractor={(item) => item.id}
        extraData={now}
        contentContainerStyle={styles.list}
        refreshing={devices.isRefetching || me.isRefetching}
        onRefresh={() => {
          void devices.refetch();
          void me.refetch();
        }}
        ListHeaderComponent={
          <Section>
            <Card tone="primary">
              <Text tone="secondary">{t('sourceInfo')}</Text>
            </Card>
          </Section>
        }
        ListEmptyComponent={
          devices.isPending || me.isPending ? (
            <Section>
              <Skeleton height={180} />
            </Section>
          ) : failed ? (
            <EmptyState
              icon={ShieldOff}
              title={t('errorTitle')}
              body={t('errorBody')}
              action={
                <Button
                  label={t('retry')}
                  testID="devices-retry"
                  onPress={() => {
                    void devices.refetch();
                    void me.refetch();
                  }}
                />
              }
            />
          ) : (
            <EmptyState icon={Smartphone} title={t('noDevices')} body={t('noDevicesBody')} />
          )
        }
        renderItem={({ item }) => {
          const label = deviceLabel(item.model, item.platform);
          const lastSeen = t('lastSeen', {
            time: formatRelativeTime(new Date(item.last_seen_at).getTime(), now, lang),
          });
          return (
            <Section>
              <Card style={styles.card}>
                <ListRow
                  icon={item.platform === 'web' ? Laptop : Smartphone}
                  title={label.title ?? t('device')}
                  subtitle={label.detail ? `${label.detail} · ${lastSeen}` : lastSeen}
                  meta={item.id === currentId ? <Badge label={t('thisDevice')} tone="primary" /> : undefined}
                />
                {item.revoked_at ? (
                  <Badge label={t('revokedBadge')} tone="warning" />
                ) : (
                  <>
                    {item.id === me.data?.settings.active_device_id ? (
                      <Badge label={t('source')} tone="success" />
                    ) : null}
                    {item.id === currentId && item.id !== me.data?.settings.active_device_id ? (
                      <Button
                        label={t('useDevice')}
                        size="md"
                        disabled={source.isPending || revoke.isPending}
                        loading={source.isPending}
                        testID="device-use-as-source"
                        onPress={() =>
                          source.mutate(item.id, {
                            onSuccess: () => toast.success(t('sourceSaved')),
                            onError: showError,
                          })
                        }
                      />
                    ) : null}
                    {/* This phone is signed out from Profile; revoking it here would strand the session. */}
                    {item.id !== currentId ? (
                      <Button
                        label={t('revoke')}
                        variant="dangerSoft"
                        size="md"
                        disabled={source.isPending || revoke.isPending}
                        testID={`device-revoke-${item.id}`}
                        onPress={() => confirmRevoke(item.id)}
                      />
                    ) : null}
                  </>
                )}
              </Card>
            </Section>
          );
        }}
      />
    </Screen>
  );
}
const styles = StyleSheet.create({ list: { paddingBottom: spacing.huge }, card: { gap: spacing.md } });
