import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  iconTone?: 'primary' | 'neutral' | 'danger' | 'success' | 'warning';
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Compact content rendered under the title/subtitle (e.g. a status badge). */
  meta?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  divider?: boolean;
}

export function ListRow({
  title,
  subtitle,
  icon: Icon,
  iconTone = 'neutral',
  leading,
  trailing,
  meta,
  onPress,
  chevron,
  destructive,
  style,
  testID,
  divider,
}: ListRowProps) {
  const { colors } = useAppTheme();
  const tones = {
    primary: { bg: colors.primarySoft, fg: colors.primary },
    neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
  }[destructive ? 'danger' : iconTone];

  const content = (
    <View
      style={[styles.row, divider ? { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border } : null]}
    >
      {leading ??
        (Icon ? (
          <View style={[styles.icon, { backgroundColor: tones.bg }]}>
            <Icon size={20} color={tones.fg} strokeWidth={2} />
          </View>
        ) : null)}
      <View style={styles.body}>
        <Text variant="bodyStrong" tone={destructive ? 'danger' : 'primary'} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" tone="secondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? <View style={styles.meta}>{meta}</View> : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      {chevron ? <ChevronRight size={20} color={colors.textTertiary} style={styles.trailing} /> : null}
    </View>
  );

  if (!onPress)
    return (
      <View style={style} testID={testID}>
        {content}
      </View>
    );
  return (
    <PressableScale testID={testID} onPress={onPress} scaleTo={0.985} accessibilityLabel={title} style={style}>
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, minHeight: 56 },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  // Trailing accessories stay compact and never steal the title's width.
  trailing: { flexShrink: 0, maxWidth: '45%' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
});
