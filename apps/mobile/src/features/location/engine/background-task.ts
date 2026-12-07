import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { AppState, Platform } from 'react-native';
import { isCheckInPing } from '../domain/wake';
import {
  fixFromLocation,
  flush,
  handleFixes,
  LOCATION_TASK,
  onStationaryRegionExit,
  STATIONARY_REGION_TASK,
  wakeAndCheckIn,
} from './location-engine';

/**
 * Must be imported at module scope from the app entry (index.ts) so every task is
 * defined before the OS relaunches the JS runtime headlessly to deliver an event.
 * Never throw from a background task: the OS may stop delivering events.
 */
export const CHECKIN_NOTIFICATION_TASK = 'seeyou.presence.checkin';

if (!TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    try {
      await handleFixes(data.locations.map(fixFromLocation));
      // iOS may suspend us right after this wake: upload + check in while we can.
      if (Platform.OS === 'ios' && AppState.currentState !== 'active') await flush(true);
    } catch {
      // Best effort.
    }
  });
}

if (!TaskManager.isTaskDefined(STATIONARY_REGION_TASK)) {
  TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(
    STATIONARY_REGION_TASK,
    async ({ data, error }) => {
      if (error || data?.eventType !== Location.GeofencingEventType.Exit) return;
      try {
        await onStationaryRegionExit();
      } catch {
        // Best effort.
      }
    },
  );
}

if (Platform.OS !== 'web') {
  if (!TaskManager.isTaskDefined(CHECKIN_NOTIFICATION_TASK)) {
    TaskManager.defineTask<Notifications.NotificationTaskPayload>(CHECKIN_NOTIFICATION_TASK, async ({ data }) => {
      if (!isCheckInPing(data)) return Notifications.BackgroundNotificationTaskResult.NoData;
      try {
        await wakeAndCheckIn();
        return Notifications.BackgroundNotificationTaskResult.NewData;
      } catch {
        return Notifications.BackgroundNotificationTaskResult.Failed;
      }
    });
  }
  void Notifications.registerTaskAsync(CHECKIN_NOTIFICATION_TASK).catch(() => undefined);
}
