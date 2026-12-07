import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import {
  Activity,
  Battery,
  Bell,
  Clock,
  CloudUpload,
  Gauge,
  MapPin,
  RefreshCw,
  Settings,
  Wifi,
} from 'lucide-react-native';
import { useStrings } from '@/core/i18n/i18n';
import { spacing } from '@/core/theme/tokens';
import { flush, useEngineStatus } from '@/features/location/engine/location-engine';
import { Button, Card, EmptyState, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';
import { privacyStrings } from '@/features/privacy/strings';
import { usePrivacyError } from '@/features/privacy/errors';
import { useDeviceDiagnostics, useDiagnosticClock } from '@/features/privacy/useDeviceDiagnostics';
import { DiagnosticRow, type DiagnosticLevel } from '@/features/privacy/DiagnosticRow';

export default function DiagnosticsScreen() {
  const t = useStrings(privacyStrings);
  const status = useEngineStatus();
  const now = useDiagnosticClock();
  const diagnostics = useDeviceDiagnostics();
  const [working, setWorking] = useState(false);
  const showError = usePrivacyError();
  const data = diagnostics.data;
  const age = (timestamp: number | null) =>
    timestamp == null
      ? t('never')
      : now - timestamp < 60_000
        ? t('secondsAgo', { n: Math.max(0, Math.floor((now - timestamp) / 1000)) })
        : t('minutesAgo', { n: Math.max(0, Math.floor((now - timestamp) / 60_000)) });
  const permissionStatus = (value: string | undefined): DiagnosticLevel =>
    value === 'granted' ? 'ok' : value === 'denied' ? 'error' : 'warning';
  const permissionLabel = (value: string | undefined) =>
    t(
      value === 'granted'
        ? 'granted'
        : value === 'denied'
          ? 'denied'
          : value === 'undetermined'
            ? 'undetermined'
            : 'unavailable',
    );
  const act = async (action: () => Promise<unknown>) => {
    setWorking(true);
    try {
      await action();
      await diagnostics.refetch();
    } catch (error) {
      showError(error);
    } finally {
      setWorking(false);
    }
  };
  const sync = () =>
    act(async () => {
      const previousUpload = useEngineStatus.getState().lastUploadAt;
      await flush(true);
      const next = useEngineStatus.getState();
      if (next.lastError) {
        showError({ message: next.lastError });
        return;
      }
      if (next.lastUploadAt === previousUpload) toast.info(t('syncIdle'));
      else if (next.pending > 0) toast.info(t('syncPending'));
      else toast.success(t('synced'));
    });
  return (
    <Screen
      nav="back"
      title={t('diagnostics')}
      subtitle={t('diagnosticsIntro')}
      testID="diagnostics-screen"
      onRefresh={() => {
        void diagnostics.refetch();
      }}
      refreshing={diagnostics.isRefetching}
    >
      <Section>
        <Card>
          <DiagnosticRow
            title={t('engine')}
            value={t(status.state)}
            icon={Gauge}
            level={
              status.lastError || status.state === 'RESTRICTED'
                ? 'error'
                : status.state === 'TRACKING_ACTIVE' || status.state === 'TRACKING_LOW_POWER'
                  ? 'ok'
                  : 'warning'
            }
          />
          <DiagnosticRow
            title={t('profile')}
            value={t(status.profile)}
            icon={Battery}
            level={status.profile === 'low_battery' ? 'warning' : 'ok'}
          />
          <DiagnosticRow
            title={t('activity')}
            value={t(status.activity)}
            icon={Activity}
            level={status.activity === 'UNKNOWN' ? 'warning' : 'ok'}
          />
          <DiagnosticRow
            title={t('lastFix')}
            value={age(status.lastFixAt)}
            icon={MapPin}
            level={status.lastFixAt != null && now - status.lastFixAt < 300_000 ? 'ok' : 'warning'}
          />
          <DiagnosticRow
            title={t('lastUpload')}
            value={age(status.lastUploadAt)}
            icon={Clock}
            level={status.lastUploadAt != null && now - status.lastUploadAt < 300_000 ? 'ok' : 'warning'}
          />
          <DiagnosticRow
            title={t('pending')}
            value={t('queue', { n: status.pending })}
            icon={CloudUpload}
            level={status.lastError ? 'error' : status.pending > 0 ? 'warning' : 'ok'}
          />
        </Card>
      </Section>
      <Section>
        {diagnostics.isPending ? (
          <Skeleton height={240} />
        ) : diagnostics.isError ? (
          <EmptyState
            icon={Settings}
            title={t('errorTitle')}
            body={t('errorBody')}
            action={
              <Button
                label={t('retry')}
                testID="diagnostics-retry"
                onPress={() => {
                  void diagnostics.refetch();
                }}
              />
            }
          />
        ) : (
          <Card>
            <DiagnosticRow
              title={t('locationPermission')}
              value={t(
                data?.location === 'background'
                  ? 'background'
                  : data?.location === 'foreground'
                    ? 'foreground'
                    : 'denied',
              )}
              icon={MapPin}
              level={data?.location === 'background' ? 'ok' : data?.location === 'foreground' ? 'warning' : 'error'}
            />
            <DiagnosticRow
              title={t('notifications')}
              value={permissionLabel(data?.notifications)}
              icon={Bell}
              level={permissionStatus(data?.notifications)}
            />
            <DiagnosticRow
              title={t('motion')}
              value={permissionLabel(data?.motion)}
              icon={Activity}
              level={permissionStatus(data?.motion)}
            />
            <DiagnosticRow
              title={t('network')}
              value={t(
                data?.network.isInternetReachable === true
                  ? 'online'
                  : data?.network.isConnected === false || data?.network.isInternetReachable === false
                    ? 'offline'
                    : 'unavailable',
              )}
              icon={Wifi}
              level={
                data?.network.isInternetReachable === true
                  ? 'ok'
                  : data?.network.isConnected === false
                    ? 'error'
                    : 'warning'
              }
            />
          </Card>
        )}
      </Section>
      <Section>
        <View style={styles.actions}>
          <Button
            label={t('requestForeground')}
            variant="secondary"
            disabled={working}
            testID="diagnostics-request-foreground"
            onPress={() => {
              void act(Location.requestForegroundPermissionsAsync);
            }}
          />
          {Platform.OS !== 'web' ? (
            <>
              <Text variant="footnote" tone="secondary">
                {t('backgroundInfo')}
              </Text>
              <Button
                label={t('requestBackground')}
                variant="secondary"
                disabled={working || data?.location === 'none' || !data}
                testID="diagnostics-request-background"
                onPress={() => {
                  void act(Location.requestBackgroundPermissionsAsync);
                }}
              />
              <Button
                label={t('requestNotifications')}
                variant="secondary"
                disabled={working}
                testID="diagnostics-request-notifications"
                onPress={() => {
                  void act(() => Notifications.requestPermissionsAsync());
                }}
              />
              <Button
                label={t('requestMotion')}
                variant="secondary"
                disabled={working}
                testID="diagnostics-request-motion"
                onPress={() => {
                  void act(Location.requestMotionActivityPermissionsAsync);
                }}
              />
              <Button
                label={t('settings')}
                variant="ghost"
                icon={Settings}
                disabled={working}
                testID="diagnostics-open-settings"
                onPress={() => {
                  void act(Linking.openSettings);
                }}
              />
            </>
          ) : null}
          {Platform.OS === 'android' ? (
            <Card tone="muted">
              <Text variant="footnote" tone="secondary">
                {t('batteryHint')}
              </Text>
            </Card>
          ) : null}
          <Button
            label={t('sync')}
            icon={RefreshCw}
            loading={working}
            testID="diagnostics-sync"
            onPress={() => {
              void sync();
            }}
          />
        </View>
      </Section>
    </Screen>
  );
}
const styles = StyleSheet.create({ actions: { gap: spacing.md } });
