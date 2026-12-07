import { Battery, BatteryCharging, BatteryLow } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { useCountUp } from '@/shared/hooks/useCountUp';
import { Text } from '@/shared/ui';

/** Compact battery level pill: green above 20 %, red at or below. */
export const BatteryPill = memo(function BatteryPill({
  pct,
  charging,
  accessibilityLabel,
}: {
  pct: number;
  charging?: boolean | null;
  accessibilityLabel?: string;
}) {
  const { colors } = useAppTheme();
  const low = pct <= 20;
  const color = low ? colors.danger : colors.success;
  const Icon = charging ? BatteryCharging : low ? BatteryLow : Battery;
  const shown = useCountUp(pct);
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? `${pct}%`}
      style={[styles.pill, { backgroundColor: colors.surfaceMuted }]}
    >
      <Icon size={14} color={color} strokeWidth={2.2} />
      <Text variant="caption" tabular numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {`${shown}%`}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
});
