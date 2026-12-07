import { router } from 'expo-router';
import {
  BatteryLow,
  BellRing,
  Footprints,
  Gauge,
  Navigation2,
  Route,
  Siren,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { memo } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useLang, useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { elevation, motion, radius, spacing } from '@/core/theme/tokens';
import { formatClock, formatDistance, formatRelativeTime, formatSpeed, type Units } from '@/shared/domain/format';
import { Avatar, Badge, IconButton, LiveDot, PressableScale, Text } from '@/shared/ui';
import { uiStrings } from '@/shared/ui/strings';
import type { PersonView } from '../domain/person-view';
import { mapStrings } from '../strings';
import { BatteryPill } from './BatteryPill';
import { useFreshnessColor } from './freshness';
import { GrabHandle } from './GrabHandle';
import { usePresenceAlert } from './presence';

export function openDirections(lngLat: [number, number], label: string) {
  const [lng, lat] = lngLat;
  const q = encodeURIComponent(label);
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${lat},${lng}&q=${q}`
      : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  void Linking.openURL(url);
}

type TileTone = 'primary' | 'neutral' | 'danger';

const ActionTile = memo(function ActionTile({
  icon: Icon,
  label,
  tone = 'neutral',
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  tone?: TileTone;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const bg = tone === 'primary' ? colors.primarySoft : tone === 'danger' ? colors.dangerSoft : colors.surfaceMuted;
  const fg = tone === 'primary' ? colors.primary : tone === 'danger' ? colors.danger : colors.text;
  return (
    <PressableScale
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      scaleTo={0.95}
      style={[styles.tile, { backgroundColor: bg }]}
    >
      <Icon size={22} color={fg} strokeWidth={2} />
      <Text variant="caption" numberOfLines={1} style={{ color: fg }}>
        {label}
      </Text>
    </PressableScale>
  );
});

export const PersonPanel = memo(function PersonPanel({
  person,
  now,
  units,
  onClose,
}: {
  person: PersonView;
  now: number;
  units: Units;
  onClose: () => void;
}) {
  const t = useStrings(mapStrings);
  const tu = useStrings(uiStrings);
  const lang = useLang();
  const { colors, dark } = useAppTheme();
  const freshTone = useFreshnessColor(person.freshness);
  const alert = usePresenceAlert(person, now);
  const tone = alert?.color ?? freshTone;

  const ago = person.observedAt ? formatRelativeTime(person.observedAt, now, lang) : '';
  const freshness = alert
    ? alert.text
    : person.freshness === 'live'
      ? t('live')
      : person.stationary
        ? t('stillSince', { time: ago })
        : person.freshness === 'delayed'
          ? t('updated', { time: ago })
          : person.freshness === 'last_known'
            ? t('lastKnown', { time: ago })
            : t('noLocation');

  const speed = formatSpeed(person.speedMps, units);
  const activityKey = person.activity && person.activity !== 'UNKNOWN' ? (`act${person.activity}` as const) : null;
  let activity: string | null = null;
  if (activityKey && activityKey in mapStrings.en) {
    activity = t(activityKey as keyof typeof mapStrings.en);
    if (person.activity === 'IN_VEHICLE' && person.vehicle && person.vehicle !== 'UNKNOWN_VEHICLE') {
      const vk = `veh${person.vehicle}` as keyof typeof mapStrings.en;
      if (vk in mapStrings.en) activity += ` · ${t(vk)}`;
    }
    if (person.activitySource === 'USER') activity += ` (${t('byUser', { name: person.name.split(' ')[0] ?? '' })})`;
    else if (person.activitySource === 'MODEL') activity += ` (${t('probable')})`;
  }

  const stats: { icon: LucideIcon; label: string }[] = [];
  // A stale activity (e.g. "walking" hours ago) would contradict "not moving since…".
  if (activity && !person.stationary) stats.push({ icon: Footprints, label: activity });
  if (speed && !person.stationary && person.freshness !== 'last_known') stats.push({ icon: Gauge, label: speed });
  const openProfile = () => router.push({ pathname: '/person/[id]', params: { id: person.id } });

  return (
    <Animated.View
      layout={LinearTransition.springify().damping(motion.springSoft.damping)}
      style={[
        styles.panel,
        { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: dark ? 1 : 0 },
        elevation(3, colors.shadow),
      ]}
    >
      <GrabHandle />
      <View style={styles.header}>
        <PressableScale
          onPress={openProfile}
          style={styles.identity}
          accessibilityRole="button"
          accessibilityLabel={`${person.name}, ${t('details')}`}
        >
          <Avatar name={person.name} hue={person.hue} path={person.avatarPath} size={52} ring={tone} />
          <View style={styles.identityText}>
            <Text variant="headline" numberOfLines={1}>
              {person.name}
            </Text>
            <View style={styles.freshRow}>
              {alert ? (
                <alert.icon size={14} color={alert.color} strokeWidth={2.4} />
              ) : person.freshness === 'live' ? (
                <LiveDot color={tone} />
              ) : (
                <View style={[styles.dot, { backgroundColor: tone }]} />
              )}
              <Text variant="footnote" tone="secondary" numberOfLines={3} style={styles.freshText}>
                {freshness}
                {person.distanceM != null ? ` · ${t('away', { d: formatDistance(person.distanceM, units) })}` : ''}
              </Text>
            </View>
          </View>
        </PressableScale>
        {person.batteryPct != null && (
          <BatteryPill
            pct={person.batteryPct}
            charging={person.charging}
            accessibilityLabel={`${t('battery', { pct: person.batteryPct })}${person.charging ? `, ${t('charging')}` : ''}`}
          />
        )}
        <IconButton icon={X} variant="soft" size={36} onPress={onClose} accessibilityLabel={tu('close')} />
      </View>

      {(person.approximate || person.trip || person.expiresAt || person.powerSaver) && (
        <View style={styles.badges}>
          {person.powerSaver && <Badge icon={BatteryLow} label={t('powerSaver')} tone="warning" />}
          {person.approximate && <Badge label={t('approx')} tone="warning" />}
          {person.trip && (
            <Badge
              icon={Route}
              tone="primary"
              label={
                person.trip.destination_label
                  ? `${t('tripTo', { dest: person.trip.destination_label })}${person.trip.eta_at ? ` · ${t('eta', { time: formatClock(Date.parse(person.trip.eta_at)) })}` : ''}`
                  : t('tripActive')
              }
            />
          )}
          {person.expiresAt && <Badge label={t('until', { time: formatClock(person.expiresAt) })} />}
        </View>
      )}

      {stats.length > 0 && (
        <View style={styles.stats}>
          {stats.map(({ icon: Icon, label }) => (
            <View key={label} style={[styles.stat, { backgroundColor: colors.surfaceMuted }]}>
              <Icon size={15} color={colors.textSecondary} />
              <Text variant="caption" tone="secondary" tabular numberOfLines={1}>
                {label}
              </Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.actions}>
        <ActionTile
          icon={Navigation2}
          label={t('directions')}
          tone="primary"
          disabled={!person.lngLat}
          onPress={() => person.lngLat && openDirections(person.lngLat, person.name)}
        />
        <ActionTile icon={BellRing} label={t('alerts')} onPress={() => router.push('/(tabs)/places')} />
        <ActionTile icon={UserRound} label={t('profile')} onPress={openProfile} />
        <ActionTile icon={Siren} label={t('sos')} tone="danger" onPress={() => router.push('/sos')} />
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  panel: { borderRadius: radius.xxl, padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  identityText: { flex: 1, gap: 2 },
  freshRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  freshText: { flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.lg,
  },
});
