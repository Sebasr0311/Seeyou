import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';

/** Decorative sheet handle (not interactive, hidden from accessibility). */
export function GrabHandle() {
  const { colors } = useAppTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.handle, { backgroundColor: colors.border }]}
    />
  );
}

const styles = StyleSheet.create({
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
});
