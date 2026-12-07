import { useState } from 'react';
import { Alert, Linking, Platform, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { AlertTriangle, CheckCircle2, Clock, Navigation, Shield, XCircle } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useMe } from '@/core/api/hooks';
import { localeTag, useLang, useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { useSession } from '@/features/auth/session-store';
import { EmergencyCall } from '@/features/safety/EmergencyCall';
import { safetyError } from '@/features/safety/feedback';
import { SosMap } from '@/features/safety/SosMap';
import { validSosPoint } from '@/features/safety/sos-geometry';
import { safetyStrings } from '@/features/safety/strings';
import { formatClock, formatDistance } from '@/shared/domain/format';
import { Avatar, Badge, Button, Card, EmptyState, ListRow, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';

const Params = z.object({ id: z.string().uuid() });
export default function SosDetailScreen() {
  const params = Params.safeParse(useLocalSearchParams());
  const id = params.success ? params.data.id : '';
  const t = useStrings(safetyStrings);
  const lang = useLang();
  const session = useSession((s) => s.status);
  const userId = useSession((s) => s.userId);
  const me = useMe();
  const [acknowledged, setAcknowledged] = useState(false);
  const query = useQuery({
    queryKey: qk.sos(id),
    queryFn: () => api.getSos(id),
    enabled: !!id && session === 'signed_in',
    refetchInterval: 10_000,
  });
  const ack = useApiMutation(api.ackSos, [qk.sos(id), qk.notifications]);
  const cancel = useApiMutation(api.cancelSos, [qk.sos(id), qk.notifications]);
  const alert = query.data;
  const owner = alert?.owner_id === userId;
  const point = alert ? validSosPoint(alert.lat, alert.lng, alert.accuracy_m) : null;
  const seen = acknowledged || !!alert?.recipients?.find((r) => r.id === userId)?.acknowledged_at;
  const stateKeys = {
    active: 'active',
    cancelled: 'cancelledState',
    resolved: 'resolved',
    expired: 'expiredState',
  } as const;
  const confirmCancel = () =>
    Alert.alert(t('cancelConfirm'), t('cancelBody'), [
      { text: t('keep'), style: 'cancel' },
      {
        text: t('confirmCancel'),
        style: 'destructive',
        onPress: () =>
          cancel.mutate(id, {
            onSuccess: () => toast.success(t('cancelled')),
            onError: (e) => toast.error(safetyError(e, t)),
          }),
      },
    ]);
  const openDirections = () => {
    if (!point) return;
    const coordinate = `${point.lat},${point.lng}`;
    const url =
      Platform.OS === 'android'
        ? `geo:${coordinate}?q=${coordinate}`
        : Platform.OS === 'ios'
          ? `https://maps.apple.com/?daddr=${coordinate}`
          : `https://www.google.com/maps/dir/?api=1&destination=${coordinate}`;
    void Linking.openURL(url).catch(() => toast.error(t('generic')));
  };

  return (
    <Screen
      title={t('alert')}
      nav="back"
      testID="sos-detail-screen"
      onRefresh={
        id && session === 'signed_in'
          ? () => {
              void query.refetch();
            }
          : undefined
      }
      refreshing={query.isRefetching}
    >
      <Section>
        {!id ? (
          <EmptyState icon={AlertTriangle} title={t('invalid')} />
        ) : session === 'signed_out' ? (
          <EmptyState icon={Shield} title={t('expired')} />
        ) : query.isPending ? (
          <Skeleton height={300} />
        ) : query.error ? (
          <EmptyState
            icon={AlertTriangle}
            title={t('error')}
            body={safetyError(query.error, t)}
            action={
              <Button
                label={t('retry')}
                testID="sos-detail-retry"
                onPress={() => {
                  void query.refetch();
                }}
              />
            }
          />
        ) : !alert ? (
          <EmptyState icon={Shield} title={t('missing')} />
        ) : (
          <Card style={styles.stack}>
            <ListRow
              title={alert.owner_name}
              leading={<Avatar name={alert.owner_name} hue={alert.owner_hue} />}
              trailing={
                <Badge
                  icon={alert.state === 'active' ? AlertTriangle : CheckCircle2}
                  label={t(stateKeys[alert.state])}
                  tone={alert.state === 'active' ? 'danger' : 'neutral'}
                />
              }
            />
            <Text tone="secondary" variant="footnote">
              {t('started', {
                time: `${new Date(alert.started_at).toLocaleDateString(localeTag(lang), { month: 'short', day: 'numeric' })} · ${formatClock(Date.parse(alert.started_at), localeTag(lang))}`,
              })}
            </Text>
            <Text variant="bodyStrong">{t('location')}</Text>
            {point ? (
              <>
                <SosMap point={point} />
                {point.accuracy != null ? (
                  <Text variant="footnote" tone="secondary">
                    {t('accuracy', { distance: formatDistance(point.accuracy, me.data?.settings.units) })}
                  </Text>
                ) : null}
                <Button
                  label={t('directions')}
                  icon={Navigation}
                  variant="secondary"
                  testID="sos-directions"
                  onPress={openDirections}
                />
              </>
            ) : (
              <Text tone="secondary">{t('noLocation')}</Text>
            )}
            {!owner && alert.state === 'active' ? (
              <Button
                label={t(seen ? 'read' : 'seen')}
                icon={CheckCircle2}
                testID="sos-acknowledge"
                loading={ack.isPending}
                disabled={seen}
                onPress={() =>
                  ack.mutate(id, {
                    onSuccess: () => {
                      setAcknowledged(true);
                      toast.success(t('acknowledged'));
                    },
                    onError: (e) => toast.error(safetyError(e, t)),
                  })
                }
              />
            ) : null}
            {owner && alert.state === 'active' ? (
              <Button
                label={t('cancelAlert')}
                variant="dangerSoft"
                testID="sos-owner-cancel"
                loading={cancel.isPending}
                onPress={confirmCancel}
              />
            ) : null}
          </Card>
        )}
      </Section>
      {alert ? (
        <Section title={t('deliveries')}>
          <Card>
            {alert.recipients?.length ? (
              alert.recipients.map((recipient) => {
                const read = !!recipient.acknowledged_at;
                const delivered = recipient.delivery_state === 'delivered';
                const failed = recipient.delivery_state === 'failed';
                const pending = recipient.delivery_state === 'pending' || recipient.delivery_state === 'queued';
                return (
                  <ListRow
                    key={recipient.id}
                    title={recipient.display_name}
                    trailing={
                      <Badge
                        icon={read || delivered ? CheckCircle2 : failed ? XCircle : Clock}
                        tone={read || delivered ? 'success' : failed ? 'warning' : 'neutral'}
                        label={t(
                          read ? 'read' : delivered ? 'delivered' : failed ? 'failed' : pending ? 'pending' : 'unknown',
                        )}
                      />
                    }
                  />
                );
              })
            ) : (
              <Text tone="secondary">{t('noDeliveryInfo')}</Text>
            )}
            <Text variant="footnote" tone="secondary">
              {t('deliveryNote')}
            </Text>
          </Card>
        </Section>
      ) : null}
      <EmergencyCall />
    </Screen>
  );
}
const styles = StyleSheet.create({ stack: { gap: spacing.md } });
