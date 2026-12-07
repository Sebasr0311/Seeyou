import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { typography, type TypographyVariant } from '@/core/theme/tokens';

type Tone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'danger' | 'success' | 'warning' | 'inverse';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: Tone;
  align?: TextStyle['textAlign'];
  /** Tabular numerals for live values (speed, time, distance). */
  tabular?: boolean;
}

export function Text({ variant = 'body', tone = 'primary', align, tabular, style, ...rest }: TextProps) {
  const { colors } = useAppTheme();
  const color = {
    primary: colors.text,
    secondary: colors.textSecondary,
    tertiary: colors.textTertiary,
    accent: colors.primary,
    danger: colors.danger,
    success: colors.successText,
    warning: colors.warningText,
    inverse: colors.onPrimary,
  }[tone];
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[
        typography[variant],
        { color, textAlign: align },
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        variant === 'overline' ? { textTransform: 'uppercase' } : null,
        style,
      ]}
    />
  );
}
