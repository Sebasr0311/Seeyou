import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bell,
  CheckCheck,
  Footprints,
  MapPin,
  ShieldCheck,
  Siren,
  UserCheck,
  UserRoundPlus,
  type LucideIcon,
} from 'lucide-react-native';
import type { AppNotification, NotificationType } from '@/core/api/types';
import { localeTag, useLang, useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { PressableScale, Text, toast } from '@/shared/ui';
import { formatClock } from '@/shared/domain/format';
import { notificationStrings } from '../strings';
import { isNotificationResourceId } from './notification-model';

const kinds: Record<NotificationType, { icon: LucideIcon; label: keyof typeof notificationStrings.en }> = {
  invitation_accepted: { icon: UserRoundPlus, label: 'invitation' },
  sharing_started: { icon: MapPin, label: 'sharing' },
  geofence_request: { icon: UserCheck, label: 'request' },
  geofence_arrival: { icon: ArrowDownToLine, label: 'arrival' },
  geofence_departure: { icon: ArrowUpFromLine, label: 'departure' },
  trip_started: { icon: Footprints, label: 'trip' },
  trip_completed: { icon: CheckCheck, label: 'trip' },
  sos: { icon: Siren, label: 'sos' },
  sos_ack: { icon: Bell, label: 'acknowledgment' },
  account_security: { icon: ShieldCheck, label: 'security' },
};

export const NotificationRow = memo(function NotificationRow({ item }: { item: AppNotification }) {
  const t = useStrings(notificationStrings);
  const lang = useLang();
  const { colors } = useAppTheme();
  const kind = kinds[item.type];
  const Icon = kind.icon;
  const actionable = item.type === 'sos' || item.type === 'sos_ack' || item.type === 'geofence_request';
  const timestamp = Date.parse(item.created_at);
  // Rows are grouped by day, so today's rows only need the time.
  const isToday = Number.isFinite(timestamp) && new Date(timestamp).toDateString() === new Date().toDateString();
  const time = !Number.isFinite(timestamp)
    ? t('unknownDate')
    : isToday
      ? formatClock(timestamp)
      : `${new Date(timestamp).toLocaleDateString(localeTag(lang), { month: 'short', day: 'numeric' })} · ${formatClock(timestamp)}`;
  const open = () => {
    if (item.type === 'geofence_request') {
      router.push('/(tabs)/places');
      return;
    }
    if (item.type === 'sos' || item.type === 'sos_ack') {
      if (isNotificationResourceId(item.resource_id))
        router.push({ pathname: '/sos/[id]', params: { id: item.resource_id } });
      else toast.info(t('invalid'));
    }
  };
  const content = (
    <>
      <View style={[styles.icon, { backgroundColor: item.type === 'sos' ? colors.dangerSoft : colors.primarySoft }]}>
        <Icon size={22} color={item.type === 'sos' ? colors.danger : colors.primary} />
      </View>
      <View style={styles.body}>
        <Text variant="caption" tone="secondary">
          {t(kind.label)} · {time}
        </Text>
        <Text variant="bodyStrong">{item.title}</Text>
        <Text variant="callout" tone="secondary">
          {item.body}
        </Text>
      </View>
      {!item.read_at ? (
        <View accessibilityLabel={t('unread')} style={[styles.dot, { backgroundColor: colors.primary }]} />
      ) : null}
    </>
  );
  const style = [styles.row, { backgroundColor: colors.surface, borderColor: colors.border }];
  const label = `${t(item.read_at ? 'read' : 'unread')}. ${item.title}. ${item.body}`;
  return actionable ? (
    <PressableScale
      style={style}
      accessibilityLabel={label}
      onPress={open}
      testID={`notification-${item.id}`}
      scaleTo={0.985}
    >
      {content}
    </PressableScale>
  ) : (
    <View style={style} accessible accessibilityLabel={label} testID={`notification-${item.id}`}>
      {content}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: spacing.sm,
  },
  icon: { width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: spacing.sm },
});
