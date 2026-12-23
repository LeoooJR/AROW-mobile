import type { NativeStartResult } from "../../../modules/arow-mock-location/src/native-contracts";
import { waitForMockCalls } from "@/tests/wait-for-mock-calls";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { waitFor } from "@testing-library/react-native";

import { Milestone } from "@arow/contract/domain/milestone";
import type { MockLocationExecutor } from "@/features/simulation/mock-location";
import type { SimulationState } from "@/features/simulation/simulation-state";
import { SimulationController } from "@/features/simulation/simulation-controller";
import { NativeContractError } from "../../../modules/arow-mock-location/src/decode-native-result";

const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
  coordinates: { latitude: 45.74744, longitude: 4.85933 },
  label: "509+000",
});

interface SimulationFixture {
  readonly controller: SimulationController;
  readonly executor: jest.Mocked<MockLocationExecutor>;
  readonly onState: jest.Mock<void, [SimulationState]>;
  readonly unsubscribe: () => void;
}

/** Give each simulation race an independent executor and state observer. */
function prepareSimulationFixture(): SimulationFixture {
  const executor: jest.Mocked<MockLocationExecutor> = {
    checkReadiness: jest.fn().mockResolvedValue({ ready: true }),
    getSnapshot: jest.fn().mockResolvedValue({ status: "stopped" }),
    start: jest.fn().mockResolvedValue({
      latitude: 45.74744,
      longitude: 4.85933,
      status: "running",
    }),
    stop: jest.fn().mockResolvedValue({ status: "stopped" }),
  };
  const controller = new SimulationController(loadTestExecutor);
  const onState = jest.fn<void, [SimulationState]>();
  const unsubscribe = controller.subscribe(onState);
  return {
    controller,
    executor,
    onState,
    unsubscribe,
  };

  /** Route native executor operations to the mocks for this controller instance. */
  async function loadTestExecutor(): Promise<MockLocationExecutor> {
    return executor;
  }
}

/** Wait for an asynchronous native operation to publish the intended controller state. */
async function waitForControllerStatus(
  controller: SimulationController,
  status: SimulationState["status"],
): Promise<void> {
  await waitFor(assertStatus);

  /** Keep lifecycle assertions tied to the latest state the controller publishes. */
  function assertStatus(): void {
    expect(controller.state.status).toBe(status);
  }
}

describe("SimulationController", registerSimulationControllerTests);

/** Verify simulator transitions without requiring an Android location provider. */
function registerSimulationControllerTests(): void {
  test.each([{ ownsProviders: false }, { ownsProviders: true }])(
    "mock-app revocation preserves recovery and requires explicit restart (ownership $ownsProviders)",

    /** Require successful cleanup before accepting an explicit restart after provider revocation. */
    async function recoversAfterProviderRevocation({
      ownsProviders,
    }: {
      readonly ownsProviders: boolean;
    }): Promise<void> {
      const { controller, executor } = prepareSimulationFixture();
      await controller.start(milestone);
      const revoked = {
        status: "error",
        code: "MOCK_PROVIDER_NOT_SELECTED",
        ownsProviders,
      } as const;
      executor.getSnapshot.mockResolvedValue(revoked);
      await controller.reconcile();
      expect(controller.state).toMatchObject({
        status: "error",
        code: revoked.code,
        mayBeActive: ownsProviders,
        origin: "reconciliation",
      });
      if (ownsProviders) {
        expect(controller.start(milestone)).toBeUndefined();
        executor.stop.mockResolvedValue(revoked);
        controller.stop();
        await waitFor(() =>
          expect(controller.state).toMatchObject({
            status: "error",
            origin: "cleanup",
            code: revoked.code,
            mayBeActive: true,
          }),
        );
        expect(controller.start(milestone)).toBeUndefined();
        executor.stop.mockResolvedValue({ status: "stopped" });
        controller.stop();
        await waitForControllerStatus(controller, "idle");
      }
      expect(executor.start).toHaveBeenCalledTimes(1);
      executor.checkReadiness.mockResolvedValue({
        ready: false,
        code: "MOCK_PROVIDER_NOT_SELECTED",
      });
      await expect(controller.start(milestone)).resolves.toBe(false);
      expect(executor.start).toHaveBeenCalledTimes(1);
      executor.checkReadiness.mockResolvedValue({ ready: true });
      await expect(controller.start(milestone)).resolves.toBe(true);
      expect(executor.start).toHaveBeenCalledTimes(2);
    },
  );

  test(
    "retains an automatic-stop reason until explicit restart",
    retainsAutomaticStopReasonUntilExplicitRestart,
  );

  /** Retains an automatic-stop reason until explicit restart. */
  async function retainsAutomaticStopReasonUntilExplicitRestart(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    await controller.start(milestone);
    executor.getSnapshot.mockResolvedValue({
      status: "error",
      code: "LOCATION_SERVICES_DISABLED",
      ownsProviders: false,
    });
    await controller.reconcile();
    const interrupted = controller.state;
    expect(interrupted).toMatchObject({
      status: "error",
      origin: "reconciliation",
      code: "LOCATION_SERVICES_DISABLED",
      mayBeActive: false,
    });
    controller.dismissStartError(interrupted);
    expect(controller.state).toBe(interrupted);
    await controller.reconcile();
    expect(executor.start).toHaveBeenCalledTimes(1);
    await expect(controller.start(milestone)).resolves.toBe(true);
    expect(executor.start).toHaveBeenCalledTimes(2);
  }

  test(
    "accepted starts report completion; ignored starts return undefined",
    acceptedStartsReportCompletionIgnoredStartsReturnUndefined,
  );

  /** Accepted starts report completion; ignored starts return undefined. */
  async function acceptedStartsReportCompletionIgnoredStartsReturnUndefined(): Promise<void> {
    const { controller } = prepareSimulationFixture();
    const completion = controller.start(milestone);
    expect(controller.state.status).toBe("checking");
    expect(controller.start(milestone)).toBeUndefined();
    await expect(completion).resolves.toBe(true);
    expect(controller.state.status).toBe("running");
    expect(controller.start(milestone)).toBeUndefined();
  }

  test(
    "readiness failures resolve false and preserve the native error",
    readinessFailuresResolveFalseAndPreserveNativeError,
  );

  /** Readiness failures resolve false and preserve the native error. */
  async function readinessFailuresResolveFalseAndPreserveNativeError(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    executor.checkReadiness.mockResolvedValue({
      ready: false,
      code: "MOCK_PROVIDER_NOT_SELECTED",
    });
    await expect(controller.start(milestone)).resolves.toBe(false);
    expect(controller.state).toMatchObject({
      status: "error",
      code: "MOCK_PROVIDER_NOT_SELECTED",
    });
    expect(executor.start).not.toHaveBeenCalled();
  }

  test(
    "native startup exceptions resolve false without rejecting completion",
    nativeStartupExceptionsResolveFalseWithoutRejectingCompletion,
  );

  /** Native startup exceptions resolve false without rejecting completion. */
  async function nativeStartupExceptionsResolveFalseWithoutRejectingCompletion(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    executor.start.mockRejectedValueOnce(new Error("native unavailable"));
    await expect(controller.start(milestone)).resolves.toBe(false);
    expect(controller.state).toMatchObject({
      status: "error",
      origin: "start",
    });
  }

  test(
    "cancelled native startup resolves false after provider cleanup",
    cancelledNativeStartupResolvesFalseAfterProviderCleanup,
  );

  /** Cancelled native startup resolves false after provider cleanup. */
  async function cancelledNativeStartupResolvesFalseAfterProviderCleanup(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const firstFix = Promise.withResolvers<{
      status: "running";
      latitude: number;
      longitude: number;
    }>();
    executor.start.mockReturnValueOnce(firstFix.promise);
    const completion = controller.start(milestone);
    await waitForControllerStatus(controller, "starting");
    controller.stop();
    firstFix.resolve({ status: "running", ...milestone.coordinates });
    await expect(completion).resolves.toBe(false);
    expect(executor.stop).toHaveBeenCalledTimes(1);
    expect(controller.state.status).toBe("idle");
  }

  test(
    "Stop during readiness resolves false without a late native start",
    stopDuringReadinessResolvesFalseWithoutLateNativeStart,
  );

  /** Stop during readiness resolves false without a late native start. */
  async function stopDuringReadinessResolvesFalseWithoutLateNativeStart(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const readiness = Promise.withResolvers<{ ready: true }>();
    executor.checkReadiness.mockReturnValueOnce(readiness.promise);
    const completion = controller.start(milestone);
    await waitForMockCalls(executor.checkReadiness, 1);
    controller.stop();
    readiness.resolve({ ready: true });
    await expect(completion).resolves.toBe(false);
    expect(executor.start).not.toHaveBeenCalled();
    expect(controller.state.status).toBe("idle");
  }

  test(
    "uses the selected milestone after readiness and waits for the first fix",
    usesSelectedMilestoneAfterReadinessAndWaitsForFirstFix,
  );

  /** Uses the selected milestone after readiness and waits for the first fix. */
  async function usesSelectedMilestoneAfterReadinessAndWaitsForFirstFix(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const readiness = Promise.withResolvers<{ ready: true }>();
    const firstFix = Promise.withResolvers<{
      latitude: number;
      longitude: number;
      status: "running";
    }>();
    executor.checkReadiness.mockReturnValue(readiness.promise);
    executor.start.mockReturnValue(firstFix.promise);

    controller.start(milestone);
    expect(controller.state.status).toBe("checking");
    expect(executor.start).not.toHaveBeenCalled();

    readiness.resolve({ ready: true });
    await waitFor(() =>
      expect(executor.start).toHaveBeenCalledWith(45.74744, 4.85933),
    );
    expect(controller.state.status).toBe("starting");

    firstFix.resolve({
      latitude: 45.74744,
      longitude: 4.85933,
      status: "running",
    });
    await waitForControllerStatus(controller, "running");
  }

  test(
    "exposes malformed initial reconciliation as uncertain active state",
    exposesMalformedInitialReconciliationAsUncertainActiveState,
  );

  /** Exposes malformed initial reconciliation as uncertain active state. */
  async function exposesMalformedInitialReconciliationAsUncertainActiveState(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    executor.getSnapshot.mockRejectedValue(new NativeContractError("snapshot"));
    await controller.reconcile();
    expect(controller.state).toEqual({
      status: "error",
      code: "SIMULATION_UNAVAILABLE",
      mayBeActive: true,
      origin: "reconciliation",
    });
  }

  test.each([{ ownsProviders: true }, { ownsProviders: false }])(
    "uses reported ownership $ownsProviders rather than the error code",

    /** Errors with the same code can require different cleanup depending on native ownership. */
    async function usesNativeOwnershipForRecovery({
      ownsProviders,
    }: {
      readonly ownsProviders: boolean;
    }): Promise<void> {
      const { controller, executor } = prepareSimulationFixture();
      executor.start.mockResolvedValue({
        status: "error",
        code: "APPLY_FAILED",
        ownsProviders,
      });
      controller.start(milestone);
      await waitFor(() =>
        expect(controller.state).toMatchObject({
          status: "error",
          code: "APPLY_FAILED",
          mayBeActive: ownsProviders,
        }),
      );
      executor.getSnapshot.mockResolvedValue({
        status: "error",
        code: "CLEANUP_FAILED",
        ownsProviders,
      });
      await controller.reconcile();
      expect(controller.state).toMatchObject({
        code: "CLEANUP_FAILED",
        mayBeActive: ownsProviders,
      });
    },
  );

  test(
    "retains the previously applied position when reconciliation reports cleanup failure",
    retainsPreviouslyAppliedPositionWhenReconciliationReportsCleanupFailure,
  );

  /** Retains the previously applied position when reconciliation reports cleanup failure. */
  async function retainsPreviouslyAppliedPositionWhenReconciliationReportsCleanupFailure(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    controller.start(milestone);
    await waitForControllerStatus(controller, "running");
    executor.getSnapshot.mockResolvedValue({
      status: "error",
      code: "CLEANUP_FAILED",
      ownsProviders: true,
    });
    await controller.reconcile();
    expect(controller.state).toMatchObject({
      status: "error",
      mayBeActive: true,
      position: milestone.coordinates,
    });
  }

  test(
    "does not report a native interrupted start as running",
    doesNotReportNativeInterruptedStartAsRunning,
  );

  /** Does not report a native interrupted start as running. */
  async function doesNotReportNativeInterruptedStartAsRunning(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    executor.start.mockResolvedValue({ status: "stopped" });
    controller.start(milestone);
    await waitFor(() =>
      expect(controller.state).toMatchObject({
        status: "error",
        code: "APPLY_FAILED",
        mayBeActive: false,
      }),
    );
  }

  test(
    "keeps rejected start and stop results conservative",
    keepsRejectedStartAndStopResultsConservative,
  );

  /** Keeps rejected start and stop results conservative. */
  async function keepsRejectedStartAndStopResultsConservative(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    executor.start.mockRejectedValue(new NativeContractError("start"));
    controller.start(milestone);
    await waitFor(() =>
      expect(controller.state).toMatchObject({
        status: "error",
        mayBeActive: true,
      }),
    );
    executor.stop.mockRejectedValue(new NativeContractError("stop"));
    controller.stop();
    await waitFor(() =>
      expect(controller.state).toMatchObject({
        code: "CLEANUP_FAILED",
        mayBeActive: true,
      }),
    );
  }

  test(
    "cancels pending readiness before native start",
    cancelsPendingReadinessBeforeNativeStart,
  );

  /** Cancels pending readiness before native start. */
  async function cancelsPendingReadinessBeforeNativeStart(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const readiness = Promise.withResolvers<{ ready: true }>();
    executor.checkReadiness.mockReturnValue(readiness.promise);

    controller.start(milestone);
    await waitForControllerStatus(controller, "checking");
    controller.stop();
    readiness.resolve({ ready: true });

    expect(controller.state.status).toBe("idle");
    await Promise.resolve();
    expect(executor.start).not.toHaveBeenCalled();
  }

  test(
    "waits for a canceled native start to finish cleanup",
    waitsForCanceledNativeStartToFinishCleanup,
  );

  /** Waits for a canceled native start to finish cleanup. */
  async function waitsForCanceledNativeStartToFinishCleanup(): Promise<void> {
    const { controller, executor, onState } = prepareSimulationFixture();
    const start = Promise.withResolvers<{
      latitude: number;
      longitude: number;
      status: "running";
    }>();
    const stop = Promise.withResolvers<{ status: "stopped" }>();
    executor.start.mockReturnValue(start.promise);
    executor.stop.mockReturnValue(stop.promise);

    controller.start(milestone);
    await waitForControllerStatus(controller, "starting");
    controller.stop();
    expect(controller.state.status).toBe("canceling");
    controller.stop();
    controller.start(milestone);
    expect(executor.start).toHaveBeenCalledTimes(1);
    start.resolve({
      latitude: 45.74744,
      longitude: 4.85933,
      status: "running",
    });
    await waitForMockCalls(executor.stop, 1);
    expect(controller.state.status).toBe("stopping");
    stop.resolve({ status: "stopped" });
    await waitForControllerStatus(controller, "idle");
    expect(onState).not.toHaveBeenCalledWith(
      expect.objectContaining({ status: "running" }),
    );
  }

  test(
    "keeps canceled-start cleanup failure actionable",
    keepsCanceledStartCleanupFailureActionable,
  );

  /** Keeps canceled-start cleanup failure actionable. */
  async function keepsCanceledStartCleanupFailureActionable(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const start = Promise.withResolvers<{
      status: "running";
      latitude: number;
      longitude: number;
    }>();
    executor.start.mockReturnValue(start.promise);
    executor.stop.mockResolvedValue({
      code: "CLEANUP_FAILED",
      ownsProviders: true,
      status: "error",
    });

    controller.start(milestone);
    await waitForControllerStatus(controller, "starting");
    controller.stop();
    start.resolve({ status: "running", latitude: 1, longitude: 2 });
    await waitFor(() =>
      expect(controller.state).toMatchObject({
        code: "CLEANUP_FAILED",
        mayBeActive: true,
        status: "error",
      }),
    );
  }

  test(
    "cleans up a rejected start after cancellation without reporting running",
    cleansUpRejectedStartAfterCancellationWithoutReportingRunning,
  );

  /** Cleans up a rejected start after cancellation without reporting running. */
  async function cleansUpRejectedStartAfterCancellationWithoutReportingRunning(): Promise<void> {
    const { controller, executor, onState } = prepareSimulationFixture();
    const { promise: pendingStart, reject: rejectStart } =
      Promise.withResolvers<NativeStartResult>();
    executor.start.mockReturnValue(pendingStart);

    controller.start(milestone);
    await waitForControllerStatus(controller, "starting");
    controller.stop();
    rejectStart(new Error("start failed"));

    await waitForControllerStatus(controller, "idle");
    expect(executor.stop).toHaveBeenCalledTimes(1);
    expect(onState).not.toHaveBeenCalledWith(
      expect.objectContaining({ status: "running" }),
    );
  }

  test(
    "shows stopping without a position when retrying an uncertain cleanup",
    showsStoppingWithoutPositionWhenRetryingUncertainCleanup,
  );

  /** Shows stopping without a position when retrying an uncertain cleanup. */
  async function showsStoppingWithoutPositionWhenRetryingUncertainCleanup(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const stop = Promise.withResolvers<{ status: "stopped" }>();
    executor.getSnapshot.mockRejectedValue(new NativeContractError("snapshot"));
    executor.stop.mockReturnValue(stop.promise);
    await controller.reconcile();

    controller.stop();
    expect(controller.state).toEqual({
      status: "stopping",
      position: undefined,
    });
    controller.stop();
    await waitForMockCalls(executor.stop, 1);
    stop.resolve({ status: "stopped" });
    await waitForControllerStatus(controller, "idle");
  }

  test(
    "runs one cleanup at a time and allows retry after failure",
    runsOneCleanupAtTimeAndAllowsRetryAfterFailure,
  );

  /** Runs one cleanup at a time and allows retry after failure. */
  async function runsOneCleanupAtTimeAndAllowsRetryAfterFailure(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const firstStop = Promise.withResolvers<{
      code: "CLEANUP_FAILED";
      ownsProviders: boolean;
      status: "error";
    }>();
    executor.stop
      .mockReturnValueOnce(firstStop.promise)
      .mockResolvedValueOnce({ status: "stopped" });

    controller.start(milestone);
    await waitForControllerStatus(controller, "running");
    controller.stop();
    controller.stop();
    await waitForMockCalls(executor.stop, 1);

    firstStop.resolve({
      code: "CLEANUP_FAILED",
      ownsProviders: true,
      status: "error",
    });
    await waitForControllerStatus(controller, "error");
    controller.stop();
    await waitForControllerStatus(controller, "idle");
    expect(executor.stop).toHaveBeenCalledTimes(2);
  }

  test(
    "discards a snapshot read before a newer start",
    discardsSnapshotReadBeforeNewerStart,
  );

  /** Discards a snapshot read before a newer start. */
  async function discardsSnapshotReadBeforeNewerStart(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const snapshot = Promise.withResolvers<{ status: "stopped" }>();
    executor.getSnapshot.mockReturnValue(snapshot.promise);
    const reconciliation = controller.reconcile();
    await waitForMockCalls(executor.getSnapshot, 1);

    controller.start(milestone);
    await waitForControllerStatus(controller, "running");
    snapshot.resolve({ status: "stopped" });
    await reconciliation;
    expect(controller.state.status).toBe("running");
  }

  test(
    "dismisses only the same inactive failed start and rejects a late snapshot",
    dismissesOnlySameInactiveFailedStartAndRejectsLateSnapshot,
  );

  /** Dismisses only the same inactive failed start and rejects a late snapshot. */
  async function dismissesOnlySameInactiveFailedStartAndRejectsLateSnapshot(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    const snapshot = Promise.withResolvers<{ status: "stopped" }>();
    executor.getSnapshot.mockReturnValue(snapshot.promise);
    const reconciliation = controller.reconcile();
    await waitForMockCalls(executor.getSnapshot, 1);
    executor.checkReadiness.mockResolvedValue({
      ready: false,
      code: "MOCK_PROVIDER_NOT_SELECTED",
    });
    controller.start(milestone);
    await waitForControllerStatus(controller, "error");
    const firstError = controller.state;
    controller.dismissStartError(firstError);
    expect(controller.state.status).toBe("idle");
    snapshot.resolve({ status: "stopped" });
    await reconciliation;
    expect(controller.state.status).toBe("idle");

    controller.start(milestone);
    await waitForControllerStatus(controller, "error");
    controller.dismissStartError(firstError);
    expect(controller.state.status).toBe("error");
  }

  test(
    "does not dismiss cleanup or uncertain active errors",
    doesNotDismissCleanupOrUncertainActiveErrors,
  );

  /** Does not dismiss cleanup or uncertain active errors. */
  async function doesNotDismissCleanupOrUncertainActiveErrors(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    executor.getSnapshot.mockRejectedValue(new NativeContractError("snapshot"));
    await controller.reconcile();
    const reconciliationError = controller.state;
    controller.dismissStartError(reconciliationError);
    expect(controller.state).toBe(reconciliationError);

    executor.stop.mockResolvedValue({
      status: "error",
      code: "CLEANUP_FAILED",
      ownsProviders: false,
    });
    controller.stop();
    await waitForControllerStatus(controller, "error");
    const cleanupError = controller.state;
    controller.dismissStartError(cleanupError);
    expect(controller.state).toBe(cleanupError);
  }

  test(
    "does not let a late running snapshot overwrite cleanup",
    doesNotLetLateRunningSnapshotOverwriteCleanup,
  );

  /** Does not let a late running snapshot overwrite cleanup. */
  async function doesNotLetLateRunningSnapshotOverwriteCleanup(): Promise<void> {
    const { controller, executor } = prepareSimulationFixture();
    controller.start(milestone);
    await waitForControllerStatus(controller, "running");
    const snapshot = Promise.withResolvers<{
      latitude: number;
      longitude: number;
      status: "running";
    }>();
    const stop = Promise.withResolvers<{ status: "stopped" }>();
    executor.getSnapshot.mockReturnValue(snapshot.promise);
    executor.stop.mockReturnValue(stop.promise);
    const reconciliation = controller.reconcile();
    await waitForMockCalls(executor.getSnapshot, 1);

    controller.stop();
    snapshot.resolve({ latitude: 1, longitude: 2, status: "running" });
    await reconciliation;
    expect(controller.state.status).toBe("stopping");
    stop.resolve({ status: "stopped" });
    await waitForControllerStatus(controller, "idle");
  }

  test(
    "does not publish after unsubscribe, then reconciles on a new subscription",
    doesNotPublishAfterUnsubscribeThenReconcilesOnNewSubscription,
  );

  /** Does not publish after unsubscribe, then reconciles on a new subscription. */
  async function doesNotPublishAfterUnsubscribeThenReconcilesOnNewSubscription(): Promise<void> {
    const { controller, executor, onState, unsubscribe } =
      prepareSimulationFixture();
    const snapshot = Promise.withResolvers<{
      latitude: number;
      longitude: number;
      status: "running";
    }>();
    executor.getSnapshot.mockReturnValue(snapshot.promise);
    const pending = controller.reconcile();
    await waitForMockCalls(executor.getSnapshot, 1);
    unsubscribe();
    snapshot.resolve({
      latitude: 45.74744,
      longitude: 4.85933,
      status: "running",
    });
    await pending;
    expect(onState).toHaveBeenCalledTimes(1);

    executor.getSnapshot.mockResolvedValue({
      latitude: 45.74744,
      longitude: 4.85933,
      status: "running",
    });
    const newListener = jest.fn();
    controller.subscribe(newListener);
    await controller.reconcile();
    expect(newListener).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "running" }),
    );
  }

  test(
    "finishes native cleanup without notifying an unmounted listener",
    finishesNativeCleanupWithoutNotifyingUnmountedListener,
  );

  /** Finishes native cleanup without notifying an unmounted listener. */
  async function finishesNativeCleanupWithoutNotifyingUnmountedListener(): Promise<void> {
    const { controller, executor, onState, unsubscribe } =
      prepareSimulationFixture();
    const stop = Promise.withResolvers<{ status: "stopped" }>();
    executor.stop.mockReturnValue(stop.promise);
    controller.start(milestone);
    await waitForControllerStatus(controller, "running");
    controller.stop();
    expect(controller.state.status).toBe("stopping");

    unsubscribe();
    const notifications = onState.mock.calls.length;
    stop.resolve({ status: "stopped" });
    await waitForControllerStatus(controller, "idle");
    expect(onState).toHaveBeenCalledTimes(notifications);
  }
}
