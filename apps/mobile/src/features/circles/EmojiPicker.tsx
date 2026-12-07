import { StyleSheet, View } from 'react-native';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { PressableScale, Text } from '@/shared/ui';
import { circleStrings } from './strings';

const choices = [
  ['🏡', 'home'],
  ['✨', 'sparkle'],
  ['🌿', 'nature'],
  ['❤️', 'heart'],
  ['☀️', 'sun'],
  ['🧭', 'compass'],
] as const;
export function EmojiPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const t = useStrings(circleStrings);
  const { colors } = useAppTheme();
  return (
    <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t('emoji')}>
      {choices.map(([emoji, label]) => (
        <PressableScale
          key={emoji}
          accessibilityRole="radio"
          accessibilityLabel={t('emojiLabel', { name: t(label) })}
          accessibilityState={{ selected: value === emoji, checked: value === emoji, disabled: !!disabled }}
          disabled={disabled}
          testID={`circle-emoji-${label}`}
          onPress={() => onChange(emoji)}
          style={[
            styles.choice,
            {
              borderColor: value === emoji ? colors.primary : colors.border,
              backgroundColor: value === emoji ? colors.primarySoft : colors.surfaceMuted,
            },
          ]}
        >
          <Text variant="title">{emoji}</Text>
        </PressableScale>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    width: 48,
    height: 48,
    borderWidth: 1.5,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
