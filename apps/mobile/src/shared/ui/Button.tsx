import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerSoft';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'lg' | 'sm';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityHint?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon: Icon,
  loading,
  disabled,
  style,
  testID,
  accessibilityHint,
}: ButtonProps) {
  const { colors } = useAppTheme();
  const palette = {
    primary: { bg: colors.primary, fg: colors.onPrimary },
    secondary: { bg: colors.primarySoft, fg: colors.primary },
    ghost: { bg: 'transparent', fg: colors.primary },
    danger: { bg: colors.dangerSolid, fg: '#FFFFFF' },
    dangerSoft: { bg: colors.dangerSoft, fg: colors.danger },
  }[variant];
  // minHeight (not height) so long labels can wrap to a second line at large font scales.
  const minHeight = size === 'lg' ? 56 : size === 'md' ? 48 : 38;

  return (
    <PressableScale
      testID={testID}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      haptic={variant === 'primary' || variant === 'danger' ? 'medium' : 'light'}
      style={[
        styles.base,
        { backgroundColor: palette.bg, minHeight, borderRadius: size === 'sm' ? radius.pill : radius.lg },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={styles.row}>
          {Icon ? <Icon size={size === 'sm' ? 16 : 20} color={palette.fg} strokeWidth={2.2} /> : null}
          <Text
            variant={size === 'sm' ? 'caption' : 'bodyStrong'}
            align="center"
            style={[styles.label, { color: palette.fg }]}
            numberOfLines={2}
          >
            {label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, maxWidth: '100%' },
  label: { flexShrink: 1 },
});
