import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { haptic } from './PressableScale';
import { Text } from './Text';

export interface Choice<T extends string> {
  value: T;
  label: string;
  /** One short line under the label, e.g. what "Automatic" currently resolves to. */
  description?: string;
}

/**
 * Single-choice list (radio group). Clearer than a segmented control when an option
 * needs explaining, such as "Automatic — same as your phone".
 */
export function ChoiceList<T extends string>({
  options,
  value,
  onChange,
  testID,
  accessibilityLabel,
}: {
  options: Choice<T>[];
  value: T;
  onChange: (v: T) => void;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const { colors } = useAppTheme();
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={styles.list}>
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={testID ? `${testID}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={o.description ? `${o.label}. ${o.description}` : o.label}
            onPress={() => {
              if (!selected) {
                haptic('selection');
                onChange(o.value);
              }
            }}
            style={({ pressed }) => [
              styles.row,
              i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border } : null,
              pressed ? { opacity: 0.7 } : null,
            ]}
          >
            <View style={styles.body}>
              <Text variant="body" style={selected ? { color: colors.primary } : null}>
                {o.label}
              </Text>
              {o.description ? (
                <Text variant="footnote" tone="secondary">
                  {o.description}
                </Text>
              ) : null}
            </View>
            <View
              style={[
                styles.radio,
                selected
                  ? { backgroundColor: colors.primary, borderColor: colors.primary }
                  : { borderColor: colors.border },
              ]}
            >
              {selected ? <Check size={14} color={colors.onPrimary} strokeWidth={3} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {},
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: spacing.sm },
  body: { flex: 1, gap: 2 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
