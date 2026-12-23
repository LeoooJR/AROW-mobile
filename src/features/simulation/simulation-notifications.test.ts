import { AppState, PermissionsAndroid, Platform } from "react-native";

import { prepareSimulationNotifications } from "./simulation-notifications";

const visibility = jest.fn();
const isCurrent = jest.fn();
const originalOS = Platform.OS;
const originalState = AppState.currentState;

beforeEach(prepareAndroidConsentFixture);

/** Start each consent case on an active Android platform with controllable permission APIs. */
function prepareAndroidConsentFixture(): void {
  jest.clearAllMocks();
  isCurrent.mockReturnValue(true);
  jest.spyOn(Platform, "Version", "get").mockReturnValue(33);
  Platform.OS = "android";
  AppState.currentState = "active";
  jest.spyOn(PermissionsAndroid, "check").mockResolvedValue(false);
  jest.spyOn(PermissionsAndroid, "request").mockResolvedValue("granted");
  visibility.mockResolvedValue(true);
}

afterEach(restoreConsentPlatformState);

/** Reinstate the original platform and foreground state after each consent case. */
function restoreConsentPlatformState(): void {
  jest.restoreAllMocks();
  Platform.OS = originalOS;
  AppState.currentState = originalState;
}

test.each(["granted", "denied", "never_ask_again"] as const)(
  "requests contextually and continues after %s using actual visibility",
  usesActualNotificationVisibilityAfterConsent,
);

/** Simulation availability depends on the native notification capability rather than a prompt outcome alone. */ async function usesActualNotificationVisibilityAfterConsent(
  result: "granted" | "denied" | "never_ask_again",
): Promise<void> {
  jest.mocked(PermissionsAndroid.request).mockResolvedValue(result);
  visibility.mockResolvedValue(result === "granted");
  await expect(
    prepareSimulationNotifications(isCurrent, visibility),
  ).resolves.toEqual({
    notificationVisible: result === "granted",
  });
  expect(PermissionsAndroid.request).toHaveBeenCalledWith(
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
  );
  expect(visibility).toHaveBeenCalledTimes(1);
}

test(
  "already granted consent still checks disabled notifications or channel",
  alreadyGrantedConsentStillChecksDisabledNotificationsOrChannel,
);

/** Already granted consent still checks disabled notifications or channel. */
async function alreadyGrantedConsentStillChecksDisabledNotificationsOrChannel(): Promise<void> {
  jest.mocked(PermissionsAndroid.check).mockResolvedValue(true);
  visibility.mockResolvedValue(false);
  await expect(
    prepareSimulationNotifications(isCurrent, visibility),
  ).resolves.toEqual({
    notificationVisible: false,
  });
  expect(PermissionsAndroid.request).not.toHaveBeenCalled();
}

test(
  "older Android skips the runtime permission request",
  olderAndroidSkipsRuntimePermissionRequest,
);

/** Older Android skips the runtime permission request. */
async function olderAndroidSkipsRuntimePermissionRequest(): Promise<void> {
  jest.spyOn(Platform, "Version", "get").mockReturnValue(32);
  await prepareSimulationNotifications(isCurrent, visibility);
  expect(PermissionsAndroid.check).not.toHaveBeenCalled();
  expect(PermissionsAndroid.request).not.toHaveBeenCalled();
  expect(visibility).toHaveBeenCalled();
}

test.each(["ios", "web"] as const)(
  "%s skips Android consent regardless of its version",
  skipsAndroidPermissionOutsideAndroid,
);

/** Non-Android platforms must never invoke Android notification consent. */ async function skipsAndroidPermissionOutsideAndroid(
  platform: "ios" | "web",
): Promise<void> {
  Platform.OS = platform;
  jest.spyOn(Platform, "Version", "get").mockReturnValue("33");
  await expect(
    prepareSimulationNotifications(isCurrent, visibility),
  ).resolves.toEqual({
    notificationVisible: true,
  });
  expect(PermissionsAndroid.check).not.toHaveBeenCalled();
  expect(PermissionsAndroid.request).not.toHaveBeenCalled();
  expect(visibility).toHaveBeenCalledTimes(1);
}

describe.each(["background", "inactive"] as const)(
  "%s preparation",
  registerInactiveNotificationTests,
);

/** Run the same no-prompt requirements in both inactive app states. */
function registerInactiveNotificationTests(
  state: "background" | "inactive",
): void {
  test.each([{ visible: true }, { visible: false }])(
    "reports actual visibility ($visible) without prompting",
    reportsVisibilityWithoutBackgroundPrompt,
  );

  /** Observe Android notification settings when the app cannot start a permission prompt. */
  async function reportsVisibilityWithoutBackgroundPrompt({
    visible,
  }: {
    readonly visible: boolean;
  }): Promise<void> {
    AppState.currentState = state;
    visibility.mockResolvedValue(visible);
    await expect(
      prepareSimulationNotifications(isCurrent, visibility),
    ).resolves.toEqual({ notificationVisible: visible });
    expect(PermissionsAndroid.check).not.toHaveBeenCalled();
    expect(PermissionsAndroid.request).not.toHaveBeenCalled();
    expect(visibility).toHaveBeenCalledTimes(1);
  }
}

test(
  "a permission dialog resolving before activity resume still queries visibility",
  aPermissionDialogResolvingBeforeActivityResumeStillQueriesVisibility,
);

/** A permission dialog resolving before activity resume still queries visibility. */
async function aPermissionDialogResolvingBeforeActivityResumeStillQueriesVisibility(): Promise<void> {
  jest.mocked(PermissionsAndroid.request).mockImplementation(async () => {
    AppState.currentState = "background";
    return "denied";
  });
  await expect(
    prepareSimulationNotifications(isCurrent, visibility),
  ).resolves.toEqual({
    notificationVisible: true,
  });
  expect(visibility).toHaveBeenCalledTimes(1);
}

test(
  "leaving during the permission check never opens a background prompt",
  leavingDuringPermissionCheckNeverOpensBackgroundPrompt,
);

/** Leaving during the permission check never opens a background prompt. */
async function leavingDuringPermissionCheckNeverOpensBackgroundPrompt(): Promise<void> {
  jest.mocked(PermissionsAndroid.check).mockImplementation(async () => {
    AppState.currentState = "background";
    return false;
  });
  await expect(
    prepareSimulationNotifications(isCurrent, visibility),
  ).resolves.toEqual({
    notificationVisible: true,
  });
  expect(PermissionsAndroid.request).not.toHaveBeenCalled();
  expect(visibility).toHaveBeenCalledTimes(1);
}

test(
  "Stop during permission checking prevents a later prompt",
  stopDuringPermissionCheckingPreventsLaterPrompt,
);

/** Stop during permission checking prevents a later prompt. */
async function stopDuringPermissionCheckingPreventsLaterPrompt(): Promise<void> {
  jest.mocked(PermissionsAndroid.check).mockImplementation(async () => {
    isCurrent.mockReturnValue(false);
    return false;
  });
  await expect(
    prepareSimulationNotifications(isCurrent, visibility),
  ).resolves.toEqual({ notificationVisible: false });
  expect(PermissionsAndroid.request).not.toHaveBeenCalled();
  expect(visibility).not.toHaveBeenCalled();
}

test(
  "Stop during the permission dialog skips its stale visibility query",
  stopDuringPermissionDialogSkipsItsStaleVisibilityQuery,
);

/** Stop during the permission dialog skips its stale visibility query. */
async function stopDuringPermissionDialogSkipsItsStaleVisibilityQuery(): Promise<void> {
  jest.mocked(PermissionsAndroid.request).mockImplementation(async () => {
    isCurrent.mockReturnValue(false);
    return "granted";
  });
  await expect(
    prepareSimulationNotifications(isCurrent, visibility),
  ).resolves.toEqual({ notificationVisible: false });
  expect(visibility).not.toHaveBeenCalled();
}

test.each(["check", "request", "visibility"])(
  "propagates %s failures",
  reportsNotificationPreparationFailure,
);

/** The simulation owner must receive errors that prevent notification preparation. */ async function reportsNotificationPreparationFailure(
  source: string,
): Promise<void> {
  const error = new Error("unavailable");
  if (source === "check")
    jest.mocked(PermissionsAndroid.check).mockRejectedValue(error);
  else if (source === "request")
    jest.mocked(PermissionsAndroid.request).mockRejectedValue(error);
  else visibility.mockRejectedValue(error);
  await expect(
    prepareSimulationNotifications(isCurrent, visibility),
  ).rejects.toBe(error);
}
