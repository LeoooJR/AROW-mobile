import { AppState, PermissionsAndroid } from "react-native";

import { isAppActive } from "@/utils/app-state";
import { isAndroidVersionAtLeast } from "@/utils/platform";

const ANDROID_NOTIFICATION_PERMISSION_API_LEVEL = 33;

export interface NotificationPreparation {
  readonly notificationVisible: boolean;
}

/** Ask the native bridge whether Android can surface the running simulation notification. */
async function canShowSimulationNotification(): Promise<boolean> {
  if (process.env.EXPO_OS !== "android") return false;
  const native = (
    await import("../../../modules/arow-mock-location/src/ArowMockLocationModule")
  ).default;
  return native.canShowSimulationNotification();
}

/** Request notification permission only while the initiating simulation action is current. */
export async function prepareSimulationNotifications(
  isCurrent: () => boolean,
  canShowNotification: () => Promise<boolean> = canShowSimulationNotification,
): Promise<NotificationPreparation> {
  if (!isCurrent()) return { notificationVisible: false };
  if (
    isAndroidVersionAtLeast(ANDROID_NOTIFICATION_PERMISSION_API_LEVEL) &&
    isAppActive(AppState.currentState)
  ) {
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    const granted = await PermissionsAndroid.check(permission);
    if (!isCurrent()) return { notificationVisible: false };
    if (!granted && isAppActive(AppState.currentState)) {
      await PermissionsAndroid.request(permission);
    }
  }
  if (!isCurrent()) return { notificationVisible: false };
  const notificationVisible = await canShowNotification();
  return { notificationVisible };
}
