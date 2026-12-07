import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { elevation } from '@/core/theme/tokens';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface IconButtonProps {
  icon: LucideIcon;
  onPress?: () => void;
  accessibilityLabel: string;
  variant?: 'surface' | 'soft' | 'primary' | 'plain' | 'danger';
  size?: number;
  badge?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  floating?: boolean;
  disabled?: boolean;
}

export function IconButton({
  icon: Icon,
  onPress,
  accessibilityLabel,
  variant = 'surface',
  size = 44,
  badge,
  style,
  testID,
  floating,
  disabled,
}: IconButtonProps) {
  const { colors } = useAppTheme();
  const bg = {
    surface: colors.surface,
    soft: colors.surfaceMuted,
    primary: colors.primary,
    plain: 'transparent',
    danger: colors.dangerSoft,
  }[variant];
  const fg = variant === 'primary' ? colors.onPrimary : variant === 'danger' ? colors.danger : colors.text;
  return (
    <PressableScale
      testID={testID}
      accessibilityLabel={badge ? `${accessibilityLabel}, ${badge > 9 ? '9+' : badge}` : accessibilityLabel}
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={6}
      scaleTo={0.9}
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2.6, backgroundColor: bg },
        floating ? elevation(2, colors.shadow) : null,
        style,
      ]}
    >
      <Icon size={Math.round(size * 0.46)} color={fg} strokeWidth={2} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: colors.dangerSolid, borderColor: colors.surface }]}>
          <Text variant="caption" style={styles.badgeText}>
            {badge > 9 ? '9+' : badge}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 10, lineHeight: 12 },
});
