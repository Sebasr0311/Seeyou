import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { currentLang } from '@/core/i18n/i18n';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureAndroidChannels() {
  if (Platform.OS !== 'android') return;
  const es = currentLang() === 'es';
  await Notifications.setNotificationChannelAsync('default', {
    name: 'General',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  await Notifications.setNotificationChannelAsync('safety', {
    name: es ? 'Seguridad y SOS' : 'Safety & SOS',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 400, 200, 400],
  });
}

/** Returns an Expo push token if the user already granted (or now grants) permission. */
export async function getPushToken(ask: boolean): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  try {
    await ensureAndroidChannels();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
      Constants.easConfig?.projectId;
    if (!projectId) return null;
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch {
    return null;
  }
}

/**
 * Push payloads carry only a type + resource id (never coordinates). On tap we route
 * to the screen, which re-fetches authorised data from the server.
 */
export function routeForNotification(data: Record<string, unknown> | undefined) {
  const type = typeof data?.type === 'string' ? data.type : null;
  const id = typeof data?.resource_id === 'string' ? data.resource_id : null;
  switch (type) {
    case 'sos':
    case 'sos_ack':
      if (id) router.push({ pathname: '/sos/[id]', params: { id } });
      break;
    case 'geofence_request':
      router.push('/(tabs)/places');
      break;
    default:
      router.push('/notifications');
  }
}

const handledResponses = new Set<string>();

function handleResponse(resp: Notifications.NotificationResponse) {
  const id = resp.notification.request.identifier;
  if (handledResponses.has(id)) return;
  handledResponses.add(id);
  if (resp.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  routeForNotification(resp.notification.request.content.data as Record<string, unknown>);
}

export function subscribeToNotificationTaps(): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
  // A tap that cold-started the app fired before this listener existed: replay it once
  // the signed-in navigator has mounted.
  let cancelled = false;
  const timer = setTimeout(() => {
    if (Platform.OS === 'web') return;
    void Notifications.getLastNotificationResponseAsync()
      .then((resp) => {
        if (!cancelled && resp) handleResponse(resp);
      })
      .catch(() => undefined);
  }, 400);
  return () => {
    cancelled = true;
    clearTimeout(timer);
    sub.remove();
  };
}
