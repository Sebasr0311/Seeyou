import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AlertTriangle, CheckCircle2, Shield } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { api } from '@/core/api/api';
import { useApiMutation, useEmergencyContacts } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { currentFix } from '@/features/location/engine/location-engine';
import { CountdownButton } from '@/features/safety/CountdownButton';
import { EmergencyCall } from '@/features/safety/EmergencyCall';
import { safetyError } from '@/features/safety/feedback';
import { safetyStrings } from '@/features/safety/strings';
import { Badge, Button, Card, EmptyState, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';

export default function SosScreen() {
  const t = useStrings(safetyStrings);
  const contacts = useEmergencyContacts();
  const [justSent, setSent] = useState<{ id: string; recipients: number } | null>(null);
  // An alert started earlier (or before an app restart) stays visible and cancellable.
  const active = useQuery({ queryKey: qk.activeSos, queryFn: api.myActiveSos });
  const sent = justSent ?? active.data ?? null;
  const [cancelled, setCancelled] = useState(false);
  const dispatching = useRef(false);
  const send = useApiMutation(
    async (_: void) => {
      const fix = await currentFix();
      if (!fix) toast.info(t('locationMissing'));
      return api.triggerSos(fix?.coords.latitude ?? null, fix?.coords.longitude ?? null, fix?.coords.accuracy ?? null);
    },
    [qk.notifications, qk.activeSos],
  );
  const cancel = useApiMutation(
    api.cancelSos,
    sent ? [qk.sos(sent.id), qk.notifications, qk.activeSos] : [qk.notifications, qk.activeSos],
  );
  const trigger = () => {
    if (dispatching.current || sent || !contacts.data?.length) return;
    dispatching.current = true;
    send.mutate(undefined, {
      onSuccess: (result) => {
        setSent(result);
        toast.success(t('sent', { count: result.recipients }));
      },
      onError: (e) => toast.error(safetyError(e, t)),
      onSettled: () => {
        dispatching.current = false;
      },
    });
  };
  const confirmCancel = () =>
    Alert.alert(t('cancelConfirm'), t('cancelBody'), [
      { text: t('keep'), style: 'cancel' },
      {
        text: t('confirmCancel'),
        style: 'destructive',
        onPress: () => {
          if (sent)
            cancel.mutate(sent.id, {
              onSuccess: () => {
                setCancelled(true);
                toast.success(t('cancelled'));
              },
              onError: (e) => toast.error(safetyError(e, t)),
            });
        },
      },
    ]);

  return (
    <Screen title={t('sos')} subtitle={t('intro')} nav="back" testID="sos-screen">
      <Section>
        <Animated.View entering={FadeInDown.duration(280)}>
          {sent ? (
            <Card tone="danger" style={styles.status}>
              <Badge
                icon={CheckCircle2}
                label={cancelled ? t('cancelled') : t('sent', { count: sent.recipients })}
                tone={cancelled ? 'neutral' : 'danger'}
              />
              <Text tone="secondary">{t('deliveryNote')}</Text>
              <Button
                label={t('viewAlert')}
                variant="secondary"
                testID="sos-view-alert"
                onPress={() => router.push({ pathname: '/sos/[id]', params: { id: sent.id } })}
              />
              {!cancelled ? (
                <Button
                  label={t('cancelAlert')}
                  variant="dangerSoft"
                  testID="sos-cancel-alert"
                  loading={cancel.isPending}
                  onPress={confirmCancel}
                />
              ) : null}
            </Card>
          ) : contacts.isPending || active.isPending ? (
            <Skeleton height={260} />
          ) : contacts.error ? (
            <EmptyState
              icon={AlertTriangle}
              title={t('error')}
              body={safetyError(contacts.error, t)}
              action={
                <Button
                  label={t('retry')}
                  testID="sos-retry"
                  onPress={() => {
                    void contacts.refetch();
                  }}
                />
              }
            />
          ) : !contacts.data?.length ? (
            <EmptyState
              icon={Shield}
              title={t('needContacts')}
              body={t('needContactsBody')}
              action={
                <Button
                  label={t('configure')}
                  testID="sos-configure-contacts"
                  onPress={() => router.push('/emergency-contacts')}
                />
              }
            />
          ) : (
            <View style={styles.status}>
              <CountdownButton disabled={send.isPending} onElapsed={trigger} />
              {send.isPending ? (
                <Text accessibilityLiveRegion="polite" align="center">
                  {t('sending')}
                </Text>
              ) : null}
            </View>
          )}
        </Animated.View>
      </Section>
      <EmergencyCall />
    </Screen>
  );
}
const styles = StyleSheet.create({ status: { gap: spacing.lg } });
