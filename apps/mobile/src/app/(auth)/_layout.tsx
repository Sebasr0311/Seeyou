import { Stack } from 'expo-router';
import { useAppTheme } from '@/core/theme/theme';

export default function AuthLayout() {
  const { colors } = useAppTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
