import { ArrowDownLeft, ArrowUpRight, ChevronRight } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useStrings } from '@/core/i18n/i18n';
import type { Contact } from '@/core/api/types';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { formatClock } from '@/shared/domain/format';
import { Avatar, PressableScale, Text } from '@/shared/ui';
import { usePresenceRingColor } from '@/features/map/components/presence';
import type { PersonView } from '@/features/map/domain/person-view';
import { isOutgoingActive } from '../domain/contacts';
import { peopleStrings } from '../strings';

/** One contact with both sharing directions made explicit (never implied). */
export const ContactRow = memo(function ContactRow({
  contact,
  person,
  now,
  onPress,
}: {
  contact: Contact;
  /** Their live view (same data as the map), when they share with me. */
  person: PersonView | null;
  now: number;
  onPress: (id: string) => void;
}) {
  const t = useStrings(peopleStrings);
  const { colors } = useAppTheme();
  const out = contact.outgoing;
  const outActive = isOutgoingActive(out, now);
  const inActive = !!contact.incoming?.active;
  // Same presence colour as the map pin; unknown location reads as neutral, never "live".
  const presenceRing = usePresenceRingColor(person);

  let outLabel = t('youDontShare');
  if (out && out.location_scope !== 'none' && (out.expires_at == null || Date.parse(out.expires_at) > now)) {
    outLabel = t('youShare', { scope: t(out.location_scope) });
    if (out.status === 'paused') outLabel += ` · ${t('paused')}`;
    else if (out.expires_at) outLabel += ` · ${t('until', { time: formatClock(Date.parse(out.expires_at)) })}`;
  }

  return (
    <PressableScale
      onPress={() => onPress(contact.id)}
      testID={`contact-${contact.id}`}
      scaleTo={0.98}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={`${contact.display_name}. ${outLabel}. ${inActive ? t('theyShare') : t('theyDontShare')}`}
      style={[styles.row, { backgroundColor: colors.surface }]}
    >
      <Avatar
        name={contact.display_name}
        hue={contact.avatar_hue}
        path={contact.avatar_path}
        size={48}
        ring={inActive ? presenceRing : null}
      />
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {contact.display_name}
        </Text>
        <View style={styles.line}>
          <ArrowUpRight size={14} color={outActive ? colors.primary : colors.textTertiary} />
          <Text variant="footnote" tone={outActive ? 'accent' : 'tertiary'} numberOfLines={2} style={styles.flex}>
            {outLabel}
          </Text>
        </View>
        <View style={styles.line}>
          <ArrowDownLeft size={14} color={inActive ? colors.success : colors.textTertiary} />
          <Text variant="footnote" tone={inActive ? 'success' : 'tertiary'} numberOfLines={1} style={styles.flex}>
            {inActive
              ? `${t('theyShare')}${contact.incoming?.location_scope === 'approximate' ? ` · ${t('approximate')}` : ''}`
              : t('theyDontShare')}
          </Text>
        </View>
      </View>
      <ChevronRight size={18} color={colors.textTertiary} />
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.xl,
  },
  body: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flex: { flex: 1 },
});
