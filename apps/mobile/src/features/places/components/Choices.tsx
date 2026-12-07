import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { PressableScale, Text } from '@/shared/ui';

export function Choice({
  label,
  selected,
  onPress,
  children,
  disabled = false,
  multiple = false,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children?: ReactNode;
  disabled?: boolean;
  /** Multi-select groups read as checkboxes; single-choice groups as radio buttons. */
  multiple?: boolean;
  testID?: string;
}) {
  const { colors } = useAppTheme();
  return (
    <PressableScale
      testID={testID}
      accessibilityLabel={label}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.choice,
        {
          backgroundColor: selected ? colors.primarySoft : colors.surface,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      {children}
      <Text variant="callout" tone={selected ? 'accent' : 'secondary'}>
        {label}
      </Text>
    </PressableScale>
  );
}
export function Choices({ children }: { children: ReactNode }) {
  return <View style={styles.wrap}>{children}</View>;
}
const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
