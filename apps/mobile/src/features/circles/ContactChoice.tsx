import { StyleSheet, View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { Contact } from '@/core/api/types';
import { useAppTheme } from '@/core/theme/theme';
import { spacing, radius } from '@/core/theme/tokens';
import { Avatar, PressableScale, Text } from '@/shared/ui';

export function ContactChoice({
  contact,
  selected,
  disabled,
  onPress,
}: {
  contact: Contact;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={contact.display_name}
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      testID={`circle-contact-${contact.id}`}
      disabled={disabled}
      onPress={onPress}
      style={[styles.row, { backgroundColor: selected ? colors.primarySoft : colors.surface }]}
    >
      <Avatar name={contact.display_name} hue={contact.avatar_hue} path={contact.avatar_path} />
      <Text variant="bodyStrong" style={styles.name}>
        {contact.display_name}
      </Text>
      <View
        style={[
          styles.check,
          {
            borderColor: selected ? colors.primary : colors.border,
            backgroundColor: selected ? colors.primary : colors.surface,
          },
        ]}
      >
        {selected ? <Check size={16} color={colors.onPrimary} /> : null}
      </View>
    </PressableScale>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.sm,
  },
  name: { flex: 1 },
  check: {
    height: 24,
    width: 24,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
