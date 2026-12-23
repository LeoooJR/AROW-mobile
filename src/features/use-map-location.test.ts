import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { act, renderHook } from "@testing-library/react-native";

import getLocationPresentation from "@/components/composites/location-bar/location-presentation";
import { Milestone } from "@arow/contract/domain/milestone";
import { useMapLocation } from "@/features/use-map-location";
import type { SimulationState } from "@/features/simulation/simulation-state";
import type { LocationState } from "@/features/real-location/real-location-state";

const mockStart = jest.fn();
const mockStop = jest.fn();
const mockDismissStartError = jest.fn();
const mockRetry = jest.fn();
const mockRequestAccess = jest.fn();
const mockOpenSettings = jest.fn();
let mockSimulation: SimulationState = { status: "idle" };
let mockRealLocation: LocationState = { status: "permissionRequired" };

jest.mock("@/features/use-simulation", () => ({
  useSimulation: () => ({
    dismissStartError: mockDismissStartError,
    start: mockStart,
    state: mockSimulation,
    stop: mockStop,
  }),
}));
jest.mock("@/features/use-real-location", () => ({
  useRealLocation: () => ({
    openSettings: mockOpenSettings,
    requestAccess: mockRequestAccess,
    retry: mockRetry,
    state: mockRealLocation,
  }),
}));

const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
  coordinates: { latitude: 45.74744, longitude: 4.85933 },
  label: "509+000",
});
const position = {
  accuracy: null,
  heading: null,
  latitude: 45.74744,
  longitude: 4.85933,
};

describe("useMapLocation", registerUseMapLocationTests);

/** Check the route's location and simulation decisions without a physical positioning source. */
function registerUseMapLocationTests(): void {
  test(
    "clean runtime interruption releases target preparation and retries the device reader once",
    cleanRuntimeInterruptionReleasesTargetPreparationAndRetriesDeviceReaderOnce,
  );

  /** Clean runtime interruption releases target preparation and retries the device reader once. */
  async function cleanRuntimeInterruptionReleasesTargetPreparationAndRetriesDeviceReaderOnce(): Promise<void> {
    mockSimulation = { status: "running", position };
    const { result, rerender } = await renderHook(useMapLocation, {
      initialProps: milestone,
    });
    mockSimulation = {
      status: "error",
      code: "LOCATION_SERVICES_DISABLED",
      origin: "reconciliation",
      mayBeActive: false,
    };
    await rerender(milestone);
    expect(result.current.canSelectSimulationTarget).toBe(true);
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(mockStart).not.toHaveBeenCalled();
    await act(result.current.onSimulationPress);
    expect(mockStart).toHaveBeenCalledWith(milestone);
    expect(mockStop).not.toHaveBeenCalled();
    await rerender(milestone);
    expect(mockRetry).toHaveBeenCalledTimes(1);
  }

  test(
    "runtime cleanup failure blocks target changes and retains retry-stop",
    runtimeCleanupFailureBlocksTargetChangesAndRetainsRetryStop,
  );

  /** Runtime cleanup failure blocks target changes and retains retry-stop. */
  async function runtimeCleanupFailureBlocksTargetChangesAndRetainsRetryStop(): Promise<void> {
    mockSimulation = {
      status: "error",
      code: "CLEANUP_FAILED",
      origin: "reconciliation",
      mayBeActive: true,
      position,
    };
    const { result } = await renderHook(useMapLocation);
    expect(result.current.canSelectSimulationTarget).toBe(false);
    expect(result.current.showSimulationAction).toBe(true);
    await act(result.current.onSimulationPress);
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockStart).not.toHaveBeenCalled();
  }

  interface TargetAvailabilityCase {
    readonly simulation: SimulationState;
    readonly allowed: boolean;
  }

  test.each([
    { simulation: { status: "idle" }, allowed: true },
    { simulation: { status: "checking" }, allowed: false },
    { simulation: { status: "starting" }, allowed: false },
    { simulation: { status: "canceling" }, allowed: false },
    { simulation: { status: "running", position }, allowed: false },
    { simulation: { status: "stopping", position }, allowed: false },
    {
      simulation: {
        status: "error",
        code: "DENIED",
        origin: "start",
        mayBeActive: false,
      },
      allowed: true,
    },
    {
      simulation: {
        status: "error",
        code: "UNKNOWN",
        origin: "start",
        mayBeActive: true,
      },
      allowed: false,
    },
    {
      simulation: {
        status: "error",
        code: "UNKNOWN",
        origin: "cleanup",
        mayBeActive: false,
      },
      allowed: false,
    },
    {
      simulation: {
        status: "error",
        code: "UNKNOWN",
        origin: "cleanup",
        mayBeActive: true,
      },
      allowed: false,
    },
    {
      simulation: {
        status: "error",
        code: "UNKNOWN",
        origin: "reconciliation",
        mayBeActive: false,
      },
      allowed: false,
    },
    {
      simulation: {
        status: "error",
        code: "UNKNOWN",
        origin: "reconciliation",
        mayBeActive: true,
      },
      allowed: false,
    },
  ] satisfies readonly TargetAvailabilityCase[])(
    "target preparation permission for $simulation is $allowed",
    gatesTargetPreparationBySimulationState,
  );

  /** Only a simulator that can accept another target should allow a new point to be prepared. */
  async function gatesTargetPreparationBySimulationState({
    simulation,
    allowed,
  }: TargetAvailabilityCase): Promise<void> {
    mockSimulation = simulation;
    const { result } = await renderHook(useMapLocation, {
      initialProps: milestone,
    });
    expect(result.current.canSelectSimulationTarget).toBe(allowed);
    expect(mockStart).not.toHaveBeenCalled();
    expect(mockStop).not.toHaveBeenCalled();
  }
  beforeEach(prepareLocationRecoveryBaseline);

  /** Begin each map-location case with an idle simulator and an unanswered location prompt. */
  function prepareLocationRecoveryBaseline(): void {
    jest.clearAllMocks();
    mockSimulation = { status: "idle" };
    mockRealLocation = { status: "permissionRequired" };
  }

  test(
    "starts only a prepared milestone and keeps stop after selection closes",
    startsOnlyPreparedMilestoneAndKeepsStopAfterSelectionCloses,
  );

  /** Starts only a prepared milestone and keeps stop after selection closes. */
  async function startsOnlyPreparedMilestoneAndKeepsStopAfterSelectionCloses(): Promise<void> {
    const { result, rerender } = await renderHook(useMapLocation, {
      initialProps: milestone,
    });
    await act(result.current.onSimulationPress);
    expect(mockStart).toHaveBeenCalledWith(milestone);

    mockSimulation = { position, status: "running" };
    await rerender(undefined);
    expect(result.current.showSimulationAction).toBe(true);
    expect(result.current.currentLocation).toEqual(position);
    await act(result.current.onSimulationPress);
    expect(mockStop).toHaveBeenCalledTimes(1);
  }

  test.each([
    [{ status: "permissionRequired" }, mockRequestAccess],
    [{ status: "denied", canAskAgain: true }, mockRequestAccess],
    [{ status: "denied", canAskAgain: false }, mockOpenSettings],
    [{ status: "servicesDisabled" }, mockRetry],
    [{ status: "error" }, mockRetry],
  ] as const)(
    "uses the real-location action for %s when stopped or recovering simulation permission",
    async (realLocation, expectedAction) => {
      mockRealLocation = realLocation;
      const { result, rerender } = await renderHook(useMapLocation);
      await act(async () => result.current.onLocationAction?.());
      expect(expectedAction).toHaveBeenCalledTimes(1);

      mockSimulation = {
        code: "LOCATION_PERMISSION_REQUIRED",
        mayBeActive: false,
        origin: "reconciliation",
        status: "error",
      };
      await rerender(undefined);
      await act(async () => result.current.onLocationAction?.());
      expect(expectedAction).toHaveBeenCalledTimes(2);
      expect(
        [mockRequestAccess, mockOpenSettings, mockRetry].filter(
          (action) => action !== expectedAction && action.mock.calls.length > 0,
        ),
      ).toEqual([]);
    },
  );

  test(
    "does not request permission while real-location permission is being checked",
    doesNotRequestPermissionWhileRealLocationPermissionIsBeingChecked,
  );

  /** Does not request permission while real-location permission is being checked. */
  async function doesNotRequestPermissionWhileRealLocationPermissionIsBeingChecked(): Promise<void> {
    mockRealLocation = { status: "checking" };
    mockSimulation = {
      code: "LOCATION_PERMISSION_REQUIRED",
      mayBeActive: false,
      origin: "reconciliation",
      status: "error",
    };
    const { result } = await renderHook(useMapLocation);
    expect(result.current.onLocationAction).toBeUndefined();
  }

  test(
    "does not offer recovery for unrelated simulation errors",
    doesNotOfferRecoveryForUnrelatedSimulationErrors,
  );

  /** Does not offer recovery for unrelated simulation errors. */
  async function doesNotOfferRecoveryForUnrelatedSimulationErrors(): Promise<void> {
    mockSimulation = {
      code: "MOCK_PROVIDER_NOT_SELECTED",
      mayBeActive: false,
      origin: "reconciliation",
      status: "error",
    };
    const { result } = await renderHook(useMapLocation);
    expect(result.current.onLocationAction).toBeUndefined();
  }

  test.each([
    [{ status: "connected", position }, "Connectée"],
    [{ status: "locating", position }, "Connexion…"],
    [{ status: "permissionRequired" }, "Autorisation requise"],
  ] as const)(
    "returns to real-location %s immediately when the searched card closes",
    async (realLocation, expectedLabel) => {
      mockRealLocation = realLocation;
      const failedStart: SimulationState = {
        code: "MOCK_PROVIDER_NOT_SELECTED",
        mayBeActive: false,
        origin: "start",
        status: "error",
      };
      mockSimulation = failedStart;
      const { result, rerender } = await renderHook(
        ({ selected }: { selected?: Milestone }) => useMapLocation(selected),
        { initialProps: { selected: milestone } },
      );
      expect(result.current.simulation).toBe(failedStart);
      expect(result.current.showSimulationAction).toBe(true);

      await rerender({ selected: undefined });
      expect(result.current.simulation.status).toBe("idle");
      expect(
        getLocationPresentation(result.current.state, result.current.simulation)
          .stateLabel,
      ).toBe(expectedLabel);
      expect(result.current.showSimulationAction).toBe(false);
      expect(mockDismissStartError).toHaveBeenCalledWith(failedStart);
      expect(result.current.onLocationAction).toBe(
        realLocation.status === "permissionRequired"
          ? mockRequestAccess
          : undefined,
      );
    },
  );

  test(
    "does not dismiss cleanup errors when the card closes",
    doesNotDismissCleanupErrorsWhenCardCloses,
  );

  /** Does not dismiss cleanup errors when the card closes. */
  async function doesNotDismissCleanupErrorsWhenCardCloses(): Promise<void> {
    mockSimulation = {
      code: "CLEANUP_FAILED",
      mayBeActive: false,
      origin: "cleanup",
      status: "error",
    };
    const { result } = await renderHook(useMapLocation);
    expect(result.current.showSimulationAction).toBe(true);
    expect(result.current.simulation.status).toBe("error");
    expect(mockDismissStartError).not.toHaveBeenCalled();
    await act(result.current.onSimulationPress);
    expect(mockStop).toHaveBeenCalledTimes(1);
  }

  test.each([{ status: "canceling" }, { status: "stopping" }] as const)(
    "keeps the stop control visible without a selected card while %s",

    /** The simulation owns its cleanup controls independently of the selected card. */
    async function keepsStopVisibleDuringCancellation(
      simulation: Extract<
        SimulationState,
        { readonly status: "canceling" | "stopping" }
      >,
    ): Promise<void> {
      mockSimulation = simulation;
      const { result } = await renderHook(useMapLocation);
      expect(result.current.showSimulationAction).toBe(true);
      await act(result.current.onSimulationPress);
      expect(mockStop).toHaveBeenCalledTimes(1);
      expect(mockStart).not.toHaveBeenCalled();
    },
  );

  test(
    "refreshes real location once after a running simulation stops",
    refreshesRealLocationOnceAfterRunningSimulationStops,
  );

  /** Refreshes real location once after a running simulation stops. */
  async function refreshesRealLocationOnceAfterRunningSimulationStops(): Promise<void> {
    mockSimulation = { position, status: "running" };
    const { result, rerender } = await renderHook(useMapLocation);
    mockSimulation = { status: "idle" };
    await rerender(undefined);
    expect(mockRetry).toHaveBeenCalledTimes(1);
    await rerender(undefined);
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(result.current.showSimulationAction).toBe(false);
  }
}
