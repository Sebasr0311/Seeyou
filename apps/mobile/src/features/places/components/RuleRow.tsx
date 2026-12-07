import { StyleSheet, View } from 'react-native';
import { X } from 'lucide-react-native';
import type { GeofenceRule } from '@/core/api/types';
import { useStrings } from '@/core/i18n/i18n';
import { spacing } from '@/core/theme/tokens';
import { Avatar, Badge, IconButton, Text } from '@/shared/ui';
import { placesStrings } from '../strings';

export function RuleRow({ rule, revoke, busy = false }: { rule: GeofenceRule; revoke?: () => void; busy?: boolean }) {
  const t = useStrings(placesStrings);
  const key =
    rule.event_type === 'arrival' ? 'ruleArrival' : rule.event_type === 'departure' ? 'ruleDeparture' : 'ruleBoth';
  return (
    <View style={styles.row}>
      <View style={styles.avatars}>
        <Avatar name={rule.subject_name} hue={rule.subject_hue} size={28} />
        <Avatar name={rule.recipient_name} hue={rule.recipient_hue} size={28} />
      </View>
      <View style={styles.body}>
        <Text variant="footnote">{t(key, { recipient: rule.recipient_name, subject: rule.subject_name })}</Text>
        <Badge
          label={t(rule.status)}
          tone={rule.status === 'active' ? 'success' : rule.status === 'pending' ? 'warning' : 'neutral'}
        />
      </View>
      {revoke && (rule.status === 'active' || rule.status === 'pending') ? (
        <IconButton
          icon={X}
          accessibilityLabel={t('revokeLabel', { name: rule.subject_name })}
          onPress={revoke}
          disabled={busy}
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  avatars: { flexDirection: 'row', gap: 2 },
  body: { flex: 1, gap: spacing.xs },
});
