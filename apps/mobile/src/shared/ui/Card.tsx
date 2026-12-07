import type { PropsWithChildren } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { elevation, radius, spacing } from '@/core/theme/tokens';

export interface CardProps extends PropsWithChildren {
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  tone?: 'surface' | 'muted' | 'primary' | 'danger';
  elevated?: boolean;
}

export function Card({ children, style, padded = true, tone = 'surface', elevated = false }: CardProps) {
  const { colors, dark } = useAppTheme();
  const bg = {
    surface: colors.surface,
    muted: colors.surfaceMuted,
    primary: colors.primarySoft,
    danger: colors.dangerSoft,
  }[tone];
  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: radius.xl,
          padding: padded ? spacing.lg : 0,
          borderWidth: tone === 'surface' && dark ? 1 : 0,
          borderColor: colors.border,
        },
        elevated ? elevation(1, colors.shadow) : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}
