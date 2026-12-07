import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useMe } from '@/core/api/hooks';
import type { ActiveTrip, TripSummary } from '@/core/api/types';
import { localeTag, useLang, useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { useAppTheme } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { useActionError } from '@/features/places/components/feedback';
import { formatClock, formatDistance, formatDuration } from '@/shared/domain/format';
import { Avatar, Badge, Button, Card, LiveDot, Text, toast } from '@/shared/ui';
import { tripsStrings } from '../strings';
import { ModeIcon } from './ModeIcon';

export function LiveTripCard({ trip }: { trip: ActiveTrip }) {
  const t = useStrings(tripsStrings);
  const { colors } = useAppTheme();
  const me = useMe();
  const onError = useActionError();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const end = useApiMutation((arrived: boolean) => api.endTrip(trip.id, arrived), [qk.activeTrip, qk.trips]);
  const endTrip = (arrived: boolean) => end.mutate(arrived, { onSuccess: () => toast.success(t('ended')), onError });
  return (
    <Card elevated style={styles.card}>
      <View style={styles.header}>
        <ModeIcon mode={trip.mode_label} size={32} />
        <View style={styles.flex}>
          <Text variant="headline">{trip.destination_label ?? t('noDestination')}</Text>
          <Text variant="caption" tone="secondary">
            {t(trip.mode_label)} · {t('indicated')}
          </Text>
        </View>
        <LiveDot color={colors.success} />
        <Text variant="caption" tone="success">
          {t('live')}
        </Text>
      </View>
      {trip.state === 'ARRIVAL_SUGGESTED' ? (
        <View style={[styles.suggestion, { backgroundColor: colors.warningSoft }]}>
          <Text variant="bodyStrong">{t('suggested')}</Text>
          <Text variant="callout">{t('suggestedBody')}</Text>
        </View>
      ) : null}
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="caption" tone="secondary">
            {t('elapsed')}
          </Text>
          <Text variant="title" tabular>
            {formatDuration(now - Date.parse(trip.start_at))}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="caption" tone="secondary">
            {t('distance')}
          </Text>
          <Text variant="title" tabular>
            {formatDistance(trip.distance_m, me.data?.settings.units)}
          </Text>
        </View>
      </View>
      {trip.eta_at ? (
        <Text variant="callout" tone="secondary">
          {t('eta', { time: formatClock(Date.parse(trip.eta_at)) })}
        </Text>
      ) : null}
      <Text variant="caption" tone="secondary">
        {t('viewers')}
      </Text>
      <View style={styles.avatars}>
        {trip.viewers.map((v) => (
          <Avatar key={v.id} name={v.display_name} hue={v.avatar_hue} size={36} />
        ))}
      </View>
      <Button
        testID="trip-arrived"
        label={t('arrived')}
        disabled={end.isPending}
        loading={end.isPending && end.variables === true}
        onPress={() => endTrip(true)}
      />
      <Button
        testID="trip-end"
        label={t('end')}
        variant="ghost"
        disabled={end.isPending}
        loading={end.isPending && end.variables === false}
        onPress={() => endTrip(false)}
      />
    </Card>
  );
}

export function RecentTripCard({ trip }: { trip: TripSummary }) {
  const t = useStrings(tripsStrings);
  const lang = useLang();
  const me = useMe();
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ModeIcon mode={trip.mode_label} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{trip.destination_label ?? t('noDestination')}</Text>
          <Text variant="footnote" tone="secondary">
            {new Date(trip.start_at).toLocaleDateString(localeTag(lang), {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </Text>
        </View>
        <Badge
          label={t(trip.state)}
          tone={trip.state === 'COMPLETED' ? 'success' : trip.state === 'ACTIVE' ? 'primary' : 'neutral'}
        />
      </View>
      <Text variant="callout" tone="secondary">
        {formatDistance(trip.distance_m, me.data?.settings.units)}
        {trip.end_at ? ` · ${formatDuration(Date.parse(trip.end_at) - Date.parse(trip.start_at))}` : ''}
      </Text>
    </Card>
  );
}
const styles = StyleSheet.create({
  card: { gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  avatars: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  suggestion: { padding: spacing.md, borderRadius: 14, gap: spacing.xs },
});
