import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/inter';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/core/query/query-client';
import { AppThemeProvider, useAppTheme } from '@/core/theme/theme';
import { usePreferences } from '@/core/preferences/preferences-store';
import { useSession } from '@/features/auth/session-store';
import { useDeviceBootstrap } from '@/features/auth/useDeviceBootstrap';
import { useLocationController } from '@/features/location/engine/useLocationController';
import { useRealtimeSync } from '@/features/map/realtime';
import { subscribeToNotificationTaps } from '@/features/notifications/push';
import { usePendingInvite } from '@/features/people/usePendingInvite';
import { ToastHost } from '@/shared/ui';

void SplashScreen.preventAutoHideAsync();

function SignedInEffects() {
  useDeviceBootstrap();
  useLocationController();
  useRealtimeSync();
  useEffect(() => subscribeToNotificationTaps(), []);
  return null;
}

function RootNavigator() {
  const { dark, colors } = useAppTheme();
  const status = useSession((s) => s.status);
  const onboardingDone = usePreferences((s) => s.onboardingDone);
  const signedIn = status === 'signed_in';
  usePendingInvite(signedIn && onboardingDone);

  const navTheme = {
    ...(dark ? DarkTheme : DefaultTheme),
    colors: {
      ...(dark ? DarkTheme : DefaultTheme).colors,
      background: colors.background,
      card: colors.surface,
      primary: colors.primary,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {signedIn ? <SignedInEffects /> : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        {/* Email-link routes work in both states: the link signs the user in mid-flow. */}
        <Stack.Screen name="auth-callback" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="reset-password" options={{ gestureEnabled: false }} />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !onboardingDone}>
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && onboardingDone}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="person/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="share/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="invite" options={{ presentation: 'modal' }} />
          <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="join/[code]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="sos/index" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="sos/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="place/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="trip/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="notifications" options={{ presentation: 'card' }} />
          <Stack.Screen name="history" options={{ presentation: 'card' }} />
          <Stack.Screen name="privacy" options={{ presentation: 'card' }} />
          <Stack.Screen name="devices" options={{ presentation: 'card' }} />
          <Stack.Screen name="diagnostics" options={{ presentation: 'card' }} />
          <Stack.Screen name="settings" options={{ presentation: 'card' }} />
          <Stack.Screen name="blocked" options={{ presentation: 'card' }} />
          <Stack.Screen name="emergency-contacts" options={{ presentation: 'modal' }} />
          <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
          <Stack.Screen name="circles/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="circle/[id]" options={{ presentation: 'card' }} />
          <Stack.Screen name="data" options={{ presentation: 'card' }} />
        </Stack.Protected>
      </Stack>
      <ToastHost />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  const status = useSession((s) => s.status);
  const init = useSession((s) => s.init);

  useEffect(() => init(), [init]);

  const ready = fontsLoaded && status !== 'loading';
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AppThemeProvider>
            <BottomSheetModalProvider>
              <RootNavigator />
            </BottomSheetModalProvider>
          </AppThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
