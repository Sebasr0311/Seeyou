import { Tabs } from 'expo-router/tabs';
import { TabBar } from '@/features/navigation/TabBar';
import { useProfileLocaleSync } from '@/features/profile/hooks/useProfileLocaleSync';

export default function TabsLayout() {
  useProfileLocaleSync();
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'shift' }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="people" />
      <Tabs.Screen name="trips" />
      <Tabs.Screen name="places" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
