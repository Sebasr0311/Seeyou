import { Eye, EyeOff, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { fonts, radius, spacing } from '@/core/theme/tokens';
import { haptic } from './PressableScale';
import { uiStrings } from './strings';
import { Text } from './Text';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string | null;
  icon?: LucideIcon;
  hint?: string;
  /** Rendered under the field instead of the hint (e.g. live password rules). */
  footer?: ReactNode;
}

export function TextField({
  label,
  error,
  icon: Icon,
  hint,
  footer,
  style,
  onFocus,
  onBlur,
  secureTextEntry,
  ...rest
}: TextFieldProps) {
  const { colors } = useAppTheme();
  const t = useStrings(uiStrings);
  const [focused, setFocused] = useState(false);
  // Password fields get a show/hide toggle so people can check what they typed.
  const [revealed, setRevealed] = useState(false);
  const secure = !!secureTextEntry && !revealed;
  const borderColor = error ? colors.danger : focused ? colors.primary : 'transparent';
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="caption" tone="secondary" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <View style={[styles.field, { backgroundColor: colors.surfaceMuted, borderColor }]}>
        {Icon ? <Icon size={20} color={focused ? colors.primary : colors.textTertiary} /> : null}
        <TextInput
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.primary}
          accessibilityLabel={label}
          {...rest}
          secureTextEntry={secure}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { color: colors.text }, style]}
        />
        {secureTextEntry ? (
          <Pressable
            testID={rest.testID ? `${rest.testID}-reveal` : undefined}
            accessibilityRole="button"
            accessibilityLabel={revealed ? t('hidePassword') : t('showPassword')}
            accessibilityState={{ checked: revealed }}
            hitSlop={12}
            onPress={() => {
              haptic('selection');
              setRevealed((v) => !v);
            }}
            style={styles.reveal}
          >
            {revealed ? (
              <EyeOff size={20} color={colors.textSecondary} />
            ) : (
              <Eye size={20} color={colors.textSecondary} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Animated.View entering={FadeIn.duration(160)}>
          <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        </Animated.View>
      ) : null}
      {footer ? (
        footer
      ) : !error && hint ? (
        <Text variant="caption" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { marginLeft: 4 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 54,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    borderWidth: 1.5,
  },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 16, paddingVertical: 14 },
  reveal: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center', marginRight: -4 },
});
