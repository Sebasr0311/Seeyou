import { UserPlus } from 'lucide-react-native';
import { memo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useLang, useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { elevation, radius, spacing } from '@/core/theme/tokens';
import { formatDistance, formatRelativeTime, type Units } from '@/shared/domain/format';
import { useCountUp } from '@/shared/hooks/useCountUp';
import { Avatar, LiveDot, PressableScale, Text } from '@/shared/ui';
import type { PersonView } from '../domain/person-view';
import { mapStrings } from '../strings';
import { BatteryPill } from './BatteryPill';
import { usePresenceAlert, usePresenceRingColor } from './presence';
import { GrabHandle } from './GrabHandle';

const AVATAR_SIZE = 44;
const ROW_PADDING_V = 10;
const ROW_HEIGHT = AVATAR_SIZE + ROW_PADDING_V * 2;
const MAX_VISIBLE_ROWS = 3;
/** Rows beyond this scroll inside the sheet so it never covers the map. */
const LIST_MAX_HEIGHT = ROW_HEIGHT * MAX_VISIBLE_ROWS + ROW_HEIGHT * 0.4;
const TEXT_INSET = spacing.lg + AVATAR_SIZE + spacing.md;

const PersonRow = memo(function PersonRow({
  person,
  now,
  units,
  index,
  animate,
  onPress,
}: {
  person: PersonView;
  now: number;
  units: Units;
  index: number;
  animate: boolean;
  onPress: (id: string) => void;
}) {
  const t = useStrings(mapStrings);
  const lang = useLang();
  const alert = usePresenceAlert(person, now);
  const ring = usePresenceRingColor(person);

  const fresh = alert
    ? alert.short
    : person.freshness === 'live'
      ? t('live')
      : person.stationary && person.observedAt
        ? t('stillSince', { time: formatRelativeTime(person.observedAt, now, lang) })
        : person.observedAt
          ? formatRelativeTime(person.observedAt, now, lang)
          : t('noLocation');
  const distance = person.distanceM != null ? t('away', { d: formatDistance(person.distanceM, units) }) : null;
  const subtitle = distance ? `${fresh} · ${distance}` : fresh;
  const battery = person.batteryPct != null ? t('battery', { pct: person.batteryPct }) : null;

  return (
    <Animated.View
      entering={
        animate
          ? FadeInDown.delay(Math.min(index, 6) * 40)
              .springify()
              .damping(18)
          : undefined
      }
    >
      <PressableScale
        onPress={() => onPress(person.id)}
        haptic="selection"
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={[person.name, subtitle, battery].filter(Boolean).join(', ')}
        style={styles.row}
      >
        <Avatar name={person.name} hue={person.hue} path={person.avatarPath} size={AVATAR_SIZE} ring={ring} />
        <View style={styles.rowText}>
          <Text variant="headline" numberOfLines={1}>
            {person.name}
          </Text>
          <View style={styles.subRow}>
            {alert ? (
              <View style={styles.subIcon}>
                <alert.icon size={12} color={alert.color} strokeWidth={2.4} />
              </View>
            ) : person.freshness === 'live' ? (
              <View style={styles.subIcon}>
                <LiveDot color={ring} size={6} />
              </View>
            ) : null}
            <Text
              variant="footnote"
              tone={alert ? 'warning' : 'secondary'}
              tabular
              numberOfLines={2}
              style={styles.shrink}
            >
              {subtitle}
            </Text>
          </View>
        </View>
        {person.batteryPct != null ? (
          <BatteryPill pct={person.batteryPct} charging={person.charging} accessibilityLabel={battery ?? undefined} />
        ) : null}
      </PressableScale>
    </Animated.View>
  );
});

export const PeopleSheet = memo(function PeopleSheet({
  people,
  now,
  units,
  onSelect,
  onInvite,
}: {
  people: PersonView[];
  now: number;
  units: Units;
  onSelect: (id: string) => void;
  onInvite: () => void;
}) {
  const t = useStrings(mapStrings);
  const { colors, dark } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const animate = !reduceMotion;
  const scrollable = people.length > MAX_VISIBLE_ROWS;
  const count = useCountUp(people.length);

  const rows = people.map((p, i) => (
    <View key={p.id}>
      {i > 0 ? <View style={[styles.separator, { backgroundColor: colors.border, marginLeft: TEXT_INSET }]} /> : null}
      <PersonRow person={p} now={now} units={units} index={i} animate={animate} onPress={onSelect} />
    </View>
  ));

  return (
    // Shadow on the outer view, clipping on the inner one: iOS drops shadows on views with overflow hidden.
    <View style={[styles.sheetShadow, { backgroundColor: colors.surface }, elevation(3, colors.shadow)]}>
      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: dark ? 1 : 0 },
        ]}
      >
        <GrabHandle />
        <View style={styles.header}>
          <Text variant="headline" accessibilityRole="header" numberOfLines={1} style={styles.shrink}>
            {t('peopleTitle', { n: count })}
          </Text>
          <PressableScale
            onPress={onInvite}
            accessibilityRole="button"
            accessibilityLabel={t('invite')}
            hitSlop={6}
            style={[styles.invite, { backgroundColor: colors.primarySoft }]}
          >
            <UserPlus size={16} color={colors.primary} strokeWidth={2.2} />
            <Text variant="callout" tone="accent">
              {t('inviteShort')}
            </Text>
          </PressableScale>
        </View>
        {scrollable ? (
          <ScrollView
            style={{ maxHeight: LIST_MAX_HEIGHT }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            {rows}
          </ScrollView>
        ) : (
          <View>{rows}</View>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  sheetShadow: { marginHorizontal: spacing.md, marginBottom: spacing.sm, borderRadius: radius.xxl },
  sheet: {
    borderRadius: radius.xxl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: ROW_HEIGHT,
    paddingVertical: ROW_PADDING_V,
    paddingHorizontal: spacing.lg,
  },
  rowText: { flex: 1, gap: 2 },
  subRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  subIcon: { marginTop: 3 },
  shrink: { flexShrink: 1 },
  separator: { height: StyleSheet.hairlineWidth },
});
