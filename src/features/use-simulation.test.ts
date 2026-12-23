import type { NativeStartResult } from "../../modules/arow-mock-location/src/native-contracts";
import { waitForMockCalls } from "@/tests/wait-for-mock-calls";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { Milestone } from "@arow/contract/domain/milestone";
import { getMockLocationExecutor } from "@/features/simulation/mock-location";
import { prepareSimulationNotifications } from "@/features/simulation/simulation-notifications";

import SimulationProvider from "@/features/simulation/simulation-provider";
import { useSimulation } from "@/features/use-simulation";

jest.mock(
  "@/features/simulation/simulation-notifications",
  /** Exercise notification readiness independently of the Android prompt. */
  function mockSimulationNotifications(): Pick<
    typeof import("@/features/simulation/simulation-notifications"),
    "prepareSimulationNotifications"
  > {
    return {
      prepareSimulationNotifications: jest.fn(),
    };
  },
);

jest.mock(
  "@/features/simulation/mock-location",
  /** Allow each simulation case to control the native executor response. */
  function mockSimulationExecutor(): Pick<
    typeof import("@/features/simulation/mock-location"),
    "getMockLocationExecutor"
  > {
    return {
      getMockLocationExecutor: jest.fn(),
    };
  },
);

const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
  coordinates: { latitude: 45.74744, longitude: 4.85933 },
  label: "509+000",
});

const executor = {
  checkReadiness: jest.fn(),
  getSnapshot: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
};

function renderSimulationHook() {
  return renderHook(useSimulation, { wrapper: SimulationProvider });
}

describe("useSimulation", registerUseSimulationTests);

/** Verify consumers can start, stop, and reconcile through the simulation provider. */
function registerUseSimulationTests(): void {
  test(
    "notification preparation follows first-fix confirmation and never blocks Stop",
    notificationPreparationFollowsFirstFixConfirmationAndNeverBlocksStop,
  );

  /** Notification preparation follows first-fix confirmation and never blocks Stop. */
  async function notificationPreparationFollowsFirstFixConfirmationAndNeverBlocksStop(): Promise<void> {
    const { promise: pendingFirstFix, resolve: firstFix } =
      Promise.withResolvers<{
        status: "running";
        latitude: number;
        longitude: number;
      }>();
    executor.start.mockReturnValueOnce(pendingFirstFix);
    const { promise: pendingNotifications, resolve: finishNotifications } =
      Promise.withResolvers<{ notificationVisible: boolean }>();
    jest
      .mocked(prepareSimulationNotifications)
      .mockReturnValueOnce(pendingNotifications);
    const { result } = await renderSimulationHook();
    await act(async () => result.current.start(milestone));
    expect(result.current.state.status).toBe("starting");
    expect(prepareSimulationNotifications).not.toHaveBeenCalled();
    await act(async () =>
      firstFix({ status: "running", ...milestone.coordinates }),
    );
    expect(result.current.state.status).toBe("running");
    expect(prepareSimulationNotifications).toHaveBeenCalledTimes(1);
    const [isCurrent] = jest.mocked(prepareSimulationNotifications).mock
      .calls[0];
    expect(isCurrent()).toBe(true);
    await act(result.current.stop);
    expect(result.current.state.status).toBe("idle");
    expect(isCurrent()).toBe(false);
    await act(async () => finishNotifications({ notificationVisible: false }));
    expect(result.current.notificationWarningId).toBe(0);
  }

  test(
    "notification exceptions warn without changing the running simulation",
    notificationExceptionsWarnWithoutChangingRunningSimulation,
  );

  /** Notification exceptions warn without changing the running simulation. */
  async function notificationExceptionsWarnWithoutChangingRunningSimulation(): Promise<void> {
    jest
      .mocked(prepareSimulationNotifications)
      .mockRejectedValueOnce(new Error("permission unavailable"));
    const warning = jest
      .spyOn(console, "warn")
      .mockImplementation(ignoreExpectedDiagnostic);
    try {
      const { result } = await renderSimulationHook();
      await act(async () => result.current.start(milestone));
      expect(result.current.state.status).toBe("running");
      expect(result.current.notificationWarningId).toBe(1);
      expect(warning).toHaveBeenCalledWith(
        "Could not verify visibility of the simulation notification",
      );
    } finally {
      warning.mockRestore();
    }

    /** Capture the expected diagnostic in the spy without printing it to Jest's output. */
    function ignoreExpectedDiagnostic(): void {}
  }

  test.each(["superseded", "unmounted", "ignored"] as const)(
    "discards stale results but preserves ignored starts (%s)",

    /** A notification preparation result may update only the simulator operation that requested it. */
    async function keepsNotificationResultWithOwningStart(
      action: "superseded" | "unmounted" | "ignored",
    ): Promise<void> {
      const { promise: pendingNotifications, resolve: finish } =
        Promise.withResolvers<{ notificationVisible: boolean }>();
      jest
        .mocked(prepareSimulationNotifications)
        .mockReturnValueOnce(pendingNotifications);
      const view = await renderSimulationHook();
      await act(async () => view.result.current.start(milestone));
      const [isCurrent] = jest.mocked(prepareSimulationNotifications).mock
        .calls[0];
      if (action === "superseded") {
        await act(view.result.current.stop);
        await act(async () => view.result.current.start(milestone));
      } else if (action === "unmounted") {
        await view.unmount();
      } else {
        await act(async () => view.result.current.start(milestone));
        expect(prepareSimulationNotifications).toHaveBeenCalledTimes(1);
      }
      expect(isCurrent()).toBe(action === "ignored");
      await act(async () => finish({ notificationVisible: false }));
      expect(view.result.current.notificationWarningId).toBe(
        action === "ignored" ? 1 : 0,
      );
    },
  );

  test(
    "native startup errors never prepare notifications",
    nativeStartupErrorsNeverPrepareNotifications,
  );

  /** Native startup errors never prepare notifications. */
  async function nativeStartupErrorsNeverPrepareNotifications(): Promise<void> {
    executor.start.mockResolvedValueOnce({
      status: "error",
      code: "START_FAILED",
      ownsProviders: false,
    });
    const { result } = await renderSimulationHook();
    await act(async () => result.current.start(milestone));
    expect(result.current.state.status).toBe("error");
    expect(prepareSimulationNotifications).not.toHaveBeenCalled();
  }

  test(
    "keeps warning events outside reconciled state and increments only on new hidden starts",
    keepsWarningEventsOutsideReconciledStateAndIncrementsOnlyOnNewHiddenStarts,
  );

  /** Keeps warning events outside reconciled state and increments only on new hidden starts. */
  async function keepsWarningEventsOutsideReconciledStateAndIncrementsOnlyOnNewHiddenStarts(): Promise<void> {
    jest.mocked(prepareSimulationNotifications).mockResolvedValue({
      notificationVisible: false,
    });
    const { result } = await renderSimulationHook();
    expect(result.current.notificationWarningId).toBe(0);
    await act(async () => result.current.start(milestone));
    await waitFor(() => expect(result.current.notificationWarningId).toBe(1));
    await act(result.current.stop);
    expect(result.current.notificationWarningId).toBe(1);
    await act(async () => result.current.start(milestone));
    await waitFor(() => expect(result.current.notificationWarningId).toBe(2));
  }
  beforeEach(prepareSimulationCommandFixture);

  /** Give each command case a fresh Android executor, readiness result, and notification state. */
  function prepareSimulationCommandFixture(): void {
    process.env.EXPO_OS = "android";
    jest.clearAllMocks();
    jest.mocked(getMockLocationExecutor).mockResolvedValue(executor);
    executor.checkReadiness.mockResolvedValue({ ready: true });
    jest.mocked(prepareSimulationNotifications).mockResolvedValue({
      notificationVisible: true,
    });
    executor.getSnapshot.mockResolvedValue({ status: "stopped" });
    executor.start.mockResolvedValue({
      latitude: 45.74744,
      longitude: 4.85933,
      status: "running",
    });
    executor.stop.mockResolvedValue({ status: "stopped" });
  }

  test(
    "requires the application simulation provider",
    requiresApplicationSimulationProvider,
  );

  /** Requires the application simulation provider. */
  async function requiresApplicationSimulationProvider(): Promise<void> {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    await expect(renderHook(useSimulation)).rejects.toThrow(
      "useSimulation must be used within SimulationProvider",
    );
    error.mockRestore();
  }

  test.each([
    "MOCK_PROVIDER_NOT_SELECTED",
    "LOCATION_SERVICES_DISABLED",
    "LOCATION_PERMISSION_REQUIRED",
  ])(
    "rejects %s before native start",
    blocksInvalidSimulationBeforeNativeStart,
  );

  /** A rejected operation must not mutate native provider ownership. */ async function blocksInvalidSimulationBeforeNativeStart(
    code: string,
  ): Promise<void> {
    executor.checkReadiness.mockResolvedValue({
      code,
      ready: false,
    });
    const { result } = await renderSimulationHook();

    await act(async () => result.current.start(milestone));
    await waitFor(() => expect(result.current.state.status).toBe("error"));
    expect(result.current.state).toMatchObject({
      code,
    });
    expect(executor.start).not.toHaveBeenCalled();
    expect(prepareSimulationNotifications).not.toHaveBeenCalled();
  }

  test(
    "applies the selected milestone once and cleans up on stop",
    appliesSelectedMilestoneOnceAndCleansUpOnStop,
  );

  /** Applies the selected milestone once and cleans up on stop. */
  async function appliesSelectedMilestoneOnceAndCleansUpOnStop(): Promise<void> {
    const { result } = await renderSimulationHook();

    await act(async () => {
      result.current.start(milestone);
      result.current.start(milestone);
    });
    await waitFor(() => expect(result.current.state.status).toBe("running"));
    expect(executor.start).toHaveBeenCalledTimes(1);
    expect(executor.start).toHaveBeenCalledWith(45.74744, 4.85933);

    await act(result.current.stop);
    await waitFor(() => expect(result.current.state.status).toBe("idle"));
    expect(executor.stop).toHaveBeenCalledTimes(1);
    expect(jest.mocked(prepareSimulationNotifications)).toHaveBeenCalledTimes(
      1,
    );
  }

  test(
    "stops a native start that completes after cancellation",
    stopsNativeStartThatCompletesAfterCancellation,
  );

  /** Stops a native start that completes after cancellation. */
  async function stopsNativeStartThatCompletesAfterCancellation(): Promise<void> {
    const { promise: pendingStart, resolve: completeStart } =
      Promise.withResolvers<NativeStartResult>();
    executor.start.mockReturnValue(pendingStart);
    const { result } = await renderSimulationHook();

    await act(async () => result.current.start(milestone));
    await waitFor(() => expect(result.current.state.status).toBe("starting"));
    await act(result.current.stop);
    expect(result.current.state.status).toBe("canceling");
    completeStart({
      latitude: 45.74744,
      longitude: 4.85933,
      status: "running",
    });
    await waitForMockCalls(executor.stop, 1);
    await waitFor(() => expect(result.current.state.status).toBe("idle"));
  }

  test(
    "restores the applied position from the native snapshot",
    restoresAppliedPositionFromNativeSnapshot,
  );

  /** Restores the applied position from the native snapshot. */
  async function restoresAppliedPositionFromNativeSnapshot(): Promise<void> {
    executor.getSnapshot.mockResolvedValue({
      latitude: 45.74744,
      longitude: 4.85933,
      status: "running",
    });
    const { result } = await renderSimulationHook();
    await waitFor(() => expect(executor.getSnapshot).toHaveBeenCalled());
    await waitFor(() => expect(result.current.state.status).toBe("running"));
  }

  test(
    "keeps an actionable error if native cleanup fails",
    keepsActionableErrorIfNativeCleanupFails,
  );

  /** Keeps an actionable error if native cleanup fails. */
  async function keepsActionableErrorIfNativeCleanupFails(): Promise<void> {
    executor.stop.mockResolvedValue({
      code: "CLEANUP_FAILED",
      ownsProviders: true,
      status: "error",
    });
    const { result } = await renderSimulationHook();
    await act(async () => result.current.start(milestone));
    await waitFor(() => expect(result.current.state.status).toBe("running"));
    await act(result.current.stop);
    await waitFor(() => expect(result.current.state.status).toBe("error"));
    expect(result.current.state).toMatchObject({
      mayBeActive: true,
      code: "CLEANUP_FAILED",
    });
  }

  test(
    "continues pending native cleanup after the hook unmounts",
    continuesPendingNativeCleanupAfterHookUnmounts,
  );

  /** Continues pending native cleanup after the hook unmounts. */
  async function continuesPendingNativeCleanupAfterHookUnmounts(): Promise<void> {
    const { promise: pendingStop, resolve: completeStop } =
      Promise.withResolvers<{ status: "stopped" }>();
    executor.stop.mockReturnValue(pendingStop);
    const { result, unmount } = await renderSimulationHook();
    await act(async () => result.current.start(milestone));
    await waitFor(() => expect(result.current.state.status).toBe("running"));
    await act(result.current.stop);
    expect(result.current.state.status).toBe("stopping");
    await unmount();
    completeStop({ status: "stopped" });
    await waitForMockCalls(executor.stop, 1);
  }
}
