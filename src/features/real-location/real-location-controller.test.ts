import { waitForMockCalls } from "@/tests/wait-for-mock-calls";
import { waitFor } from "@testing-library/react-native";
import type { AppStateStatus } from "react-native";

import { RealLocationController } from "./real-location-controller";
import type {
  LocationPermission,
  LocationUpdate,
  LocationWatcher,
  RealLocationSource,
} from "./real-location-source";

const granted: LocationPermission = {
  granted: true,
  canAskAgain: true,
  undetermined: false,
};
const update: LocationUpdate = {
  mocked: false,
  position: { latitude: 1, longitude: 2, heading: null, accuracy: 3 },
};

interface ControllerFixtureOptions {
  readonly enabled?: boolean;
  readonly initialAppState?: AppStateStatus | null;
}

interface ControllerFixture {
  readonly controller: RealLocationController;
  readonly source: jest.Mocked<RealLocationSource>;
  readonly listener: jest.Mock;
  readonly unsubscribe: () => void;
}

/** Isolate each permission and watcher race behind an independently controlled platform source. */
function prepareControllerFixture({
  enabled = true,
  initialAppState = "active",
}: ControllerFixtureOptions = {}): ControllerFixture {
  const source = {
    getPermission: jest
      .fn<ReturnType<RealLocationSource["getPermission"]>, []>()
      .mockResolvedValue(granted),
    requestPermission: jest
      .fn<ReturnType<RealLocationSource["requestPermission"]>, []>()
      .mockResolvedValue(granted),
    hasServicesEnabled: jest.fn<Promise<boolean>, []>().mockResolvedValue(true),
    watch: jest
      .fn<
        ReturnType<RealLocationSource["watch"]>,
        Parameters<RealLocationSource["watch"]>
      >()
      .mockResolvedValue({ remove: jest.fn() }),
    openSettings: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
  } satisfies RealLocationSource;
  const controller = new RealLocationController(source, {
    enabled,
    initialAppState,
  });
  const listener = jest.fn();
  const unsubscribe = controller.subscribe(listener);
  return { controller, source, listener, unsubscribe };
}

test(
  "ignores a permission check superseded by retry",
  ignoresPermissionCheckSupersededByRetry,
);

/** Ignores a permission check superseded by retry. */
async function ignoresPermissionCheckSupersededByRetry(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  const permission = Promise.withResolvers<LocationPermission>();
  source.getPermission.mockReturnValueOnce(permission.promise);
  controller.retry();
  controller.retry();
  await waitForMockCalls(source.watch, 1);
  permission.resolve({
    granted: false,
    canAskAgain: false,
    undetermined: false,
  });
  await permission.promise;
  expect(controller.state.status).toBe("locating");
}

test(
  "ignores services results after backgrounding",
  ignoresServicesResultsAfterBackgrounding,
);

/** Ignores services results after backgrounding. */
async function ignoresServicesResultsAfterBackgrounding(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  const services = Promise.withResolvers<boolean>();
  source.hasServicesEnabled.mockReturnValue(services.promise);
  await waitForMockCalls(source.hasServicesEnabled, 1);
  controller.onAppStateChange("background");
  services.resolve(true);
  await services.promise;
  expect(source.watch).not.toHaveBeenCalled();
}

test(
  "waits for foreground before starting a watcher after a backgrounded permission request",
  waitsForForegroundBeforeStartingWatcherAfterBackgroundedPermissionRequest,
);

/** Waits for foreground before starting a watcher after a backgrounded permission request. */
async function waitsForForegroundBeforeStartingWatcherAfterBackgroundedPermissionRequest(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  await waitForMockCalls(source.watch, 1);
  const request = Promise.withResolvers<LocationPermission>();
  source.requestPermission.mockReturnValueOnce(request.promise);

  controller.requestAccess();
  controller.onAppStateChange("background");
  controller.requestAccess();
  controller.retry();
  request.resolve(granted);
  await request.promise;
  expect(source.requestPermission).toHaveBeenCalledTimes(1);
  expect(source.watch).toHaveBeenCalledTimes(1);

  controller.onAppStateChange("active");
  await waitForMockCalls(source.watch, 2);
  expect(source.getPermission).toHaveBeenCalledTimes(2);
}

test(
  "defers one foreground recheck until a permission dialog settles",
  defersOneForegroundRecheckUntilPermissionDialogSettles,
);

/** Defers one foreground recheck until a permission dialog settles. */
async function defersOneForegroundRecheckUntilPermissionDialogSettles(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  await waitForMockCalls(source.watch, 1);
  const request = Promise.withResolvers<LocationPermission>();
  source.requestPermission.mockReturnValueOnce(request.promise);

  controller.requestAccess();
  controller.onAppStateChange("background");
  controller.onAppStateChange("active");
  controller.onAppStateChange("active");
  expect(source.getPermission).toHaveBeenCalledTimes(1);
  expect(source.watch).toHaveBeenCalledTimes(1);
  request.resolve(granted);

  await waitForMockCalls(source.watch, 2);
  expect(source.requestPermission).toHaveBeenCalledTimes(1);
  expect(source.getPermission).toHaveBeenCalledTimes(2);
}

test(
  "removes a watcher returned after backgrounding during an access request",
  removesWatcherReturnedAfterBackgroundingDuringAccessRequest,
);

/** Removes a watcher returned after backgrounding during an access request. */
async function removesWatcherReturnedAfterBackgroundingDuringAccessRequest(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  await waitForMockCalls(source.watch, 1);
  const late = Promise.withResolvers<LocationWatcher>();
  const removeLate = jest.fn();
  const removeResumed = jest.fn();
  source.watch
    .mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce({ remove: removeResumed });

  controller.requestAccess();
  await waitForMockCalls(source.watch, 2);
  controller.onAppStateChange("background");
  controller.onAppStateChange("active");
  late.resolve({ remove: removeLate });

  await waitForMockCalls(removeLate, 1);
  await waitForMockCalls(source.watch, 3);
  expect(removeResumed).not.toHaveBeenCalled();
}

test(
  "rechecks denied permission after the dialog returns from background",
  rechecksDeniedPermissionAfterDialogReturnsFromBackground,
);

/** Rechecks denied permission after the dialog returns from background. */
async function rechecksDeniedPermissionAfterDialogReturnsFromBackground(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  await waitForMockCalls(source.watch, 1);
  const request = Promise.withResolvers<LocationPermission>();
  const denied = {
    granted: false,
    canAskAgain: false,
    undetermined: false,
  };
  source.requestPermission.mockReturnValueOnce(request.promise);
  source.getPermission.mockResolvedValue(denied);

  controller.requestAccess();
  controller.onAppStateChange("background");
  controller.onAppStateChange("active");
  request.resolve(denied);

  await waitFor(() =>
    expect(controller.state).toEqual({ status: "denied", canAskAgain: false }),
  );
  expect(source.watch).toHaveBeenCalledTimes(1);
  expect(source.requestPermission).toHaveBeenCalledTimes(1);
}

test(
  "rechecks permission after a backgrounded request rejects",
  rechecksPermissionAfterBackgroundedRequestRejects,
);

/** Rechecks permission after a backgrounded request rejects. */
async function rechecksPermissionAfterBackgroundedRequestRejects(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  await waitForMockCalls(source.watch, 1);
  const { promise: pendingPermission, reject: rejectRequest } =
    Promise.withResolvers<LocationPermission>();
  source.requestPermission.mockReturnValueOnce(pendingPermission);

  controller.requestAccess();
  controller.onAppStateChange("background");
  controller.onAppStateChange("active");
  rejectRequest(new Error("permission unavailable"));

  await waitForMockCalls(source.watch, 2);
  expect(source.getPermission).toHaveBeenCalledTimes(2);
  expect(source.requestPermission).toHaveBeenCalledTimes(1);
  expect(controller.state.status).toBe("locating");
}

test(
  "does not check location until an initially backgrounded app becomes active",
  doesNotCheckLocationUntilInitiallyBackgroundedAppBecomesActive,
);

/** Does not check location until an initially backgrounded app becomes active. */
async function doesNotCheckLocationUntilInitiallyBackgroundedAppBecomesActive(): Promise<void> {
  const { controller, source } = prepareControllerFixture({
    initialAppState: "background",
  });
  expect(source.getPermission).not.toHaveBeenCalled();
  controller.retry();
  expect(source.getPermission).not.toHaveBeenCalled();

  controller.onAppStateChange("active");
  await waitForMockCalls(source.watch, 1);
}

test.each([null, "unknown"] as const)(
  "treats launch state %s as active",
  acceptsUnconfirmedForegroundAtLaunch,
);

/** Early app lifecycle values must not prevent the initial location check. */ async function acceptsUnconfirmedForegroundAtLaunch(
  initialAppState: "unknown" | null,
): Promise<void> {
  const { source } = prepareControllerFixture({ initialAppState });
  await waitForMockCalls(source.watch, 1);
}

test(
  "removes a late watcher without replacing the resumed watcher",
  removesLateWatcherWithoutReplacingResumedWatcher,
);

/** Removes a late watcher without replacing the resumed watcher. */
async function removesLateWatcherWithoutReplacingResumedWatcher(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  const late = Promise.withResolvers<LocationWatcher>();
  const lateRemove = jest.fn();
  const activeRemove = jest.fn();
  source.watch
    .mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce({ remove: activeRemove });
  await waitForMockCalls(source.watch, 1);
  const [staleUpdate, staleError] = source.watch.mock.calls[0];
  controller.onAppStateChange("background");
  controller.onAppStateChange("active");
  await waitForMockCalls(source.watch, 2);
  source.watch.mock.calls[1][0](update);
  staleUpdate({ ...update, mocked: true });
  staleError();
  expect(controller.state).toEqual({
    status: "connected",
    position: update.position,
  });
  late.resolve({ remove: lateRemove });
  await waitForMockCalls(lateRemove, 1);
  expect(activeRemove).not.toHaveBeenCalled();
  controller.onAppStateChange("background");
  expect(activeRemove).toHaveBeenCalledTimes(1);
}

test(
  "remount checks permission and ignores an older request's completion",
  remountChecksPermissionAndIgnoresOlderRequestSCompletion,
);

/** Remount checks permission and ignores an older request's completion. */
async function remountChecksPermissionAndIgnoresOlderRequestSCompletion(): Promise<void> {
  const { controller, source, unsubscribe } = prepareControllerFixture();
  const request = Promise.withResolvers<LocationPermission>();
  source.requestPermission.mockReturnValueOnce(request.promise);
  controller.requestAccess();
  unsubscribe();
  const detach = controller.subscribe(jest.fn());
  controller.requestAccess();
  await waitForMockCalls(source.watch, 1);
  request.resolve({ granted: false, canAskAgain: false, undetermined: false });
  await request.promise;
  expect(controller.state.status).toBe("locating");
  detach();
}

test(
  "does not let a stale settings failure replace resumed state",
  doesNotLetStaleSettingsFailureReplaceResumedState,
);

/** Does not let a stale settings failure replace resumed state. */
async function doesNotLetStaleSettingsFailureReplaceResumedState(): Promise<void> {
  const { controller, source } = prepareControllerFixture();
  const { promise: pendingSettings, reject } = Promise.withResolvers<void>();
  source.openSettings.mockReturnValue(pendingSettings);
  controller.openSettings();
  controller.onAppStateChange("background");
  controller.onAppStateChange("active");
  await waitFor(() => expect(controller.state.status).toBe("locating"));
  reject(new Error("unavailable"));
  await expect(source.openSettings.mock.results[0].value).rejects.toThrow(
    "unavailable",
  );
  expect(controller.state.status).toBe("locating");
}

test(
  "web does not check, request, or watch location",
  webDoesNotCheckRequestOrWatchLocation,
);

/** Web does not check, request, or watch location. */
function webDoesNotCheckRequestOrWatchLocation(): void {
  const { controller, source, unsubscribe } = prepareControllerFixture({
    enabled: false,
  });
  controller.requestAccess();
  controller.retry();
  controller.onAppStateChange("active");
  expect(source.getPermission).not.toHaveBeenCalled();
  expect(source.requestPermission).not.toHaveBeenCalled();
  expect(source.watch).not.toHaveBeenCalled();
  unsubscribe();
}
