import { NativeContractError } from "../../../modules/arow-mock-location/src/decode-native-result";
import type {
  NativeSnapshot,
  NativeStartResult,
} from "../../../modules/arow-mock-location/src/native-contracts";

import type { Milestone } from "@arow/contract/domain/milestone";
import type { MockLocationExecutor } from "@/features/simulation/mock-location";
import { positionFromSnapshot } from "@/features/simulation/simulation-native-snapshot";
import {
  isSimulationBusy,
  isSimulationCanceling,
  isSimulationRunning,
  isSimulationStopped,
  isSimulationStarting,
  isSimulationError,
  isSimulationDismissibleError,
  isSimulationStopRequired,
  simulationError,
  type SimulationState,
} from "@/features/simulation/simulation-state";
import type { LocationDescriptor } from "@/types/location-descriptor";

type LoadExecutor = () => Promise<MockLocationExecutor>;

/** Distinguish unavailable native support from other executor startup failures. */
function errorCode(error: unknown): string {
  return error instanceof Error && error.message === "UNSUPPORTED_PLATFORM"
    ? "UNSUPPORTED_PLATFORM"
    : "SIMULATION_UNAVAILABLE";
}

export class SimulationController {
  private simulationState: SimulationState = { status: "idle" };
  private listener?: (state: SimulationState) => void;
  private operation = 0;
  private snapshotRequest = 0;

  /** Allow the caller to supply the platform executor when simulation is first needed. */
  constructor(private readonly loadExecutor: LoadExecutor) {}

  /** Expose the current snapshot before a consumer starts observing transitions. */
  get state(): SimulationState {
    return this.simulationState;
  }

  /** Deliver the current state and later transitions to the active consumer. */
  subscribe(listener: (state: SimulationState) => void): () => void {
    this.listener = listener;
    listener(this.simulationState);
    /** Preserve a newer listener if a previous subscriber tears down late. */
    const unsubscribe = (): void => {
      if (this.listener === listener) this.listener = undefined;
    };
    return unsubscribe;
  }

  /** Start a new operation only when there is no previous simulation to clean up. */
  start(milestone: Milestone): Promise<boolean> | undefined {
    const state = this.simulationState;
    const canRetryStart = isSimulationError(state) && !state.mayBeActive;
    if (!isSimulationStopped(state) && !canRetryStart) return;
    const operation = ++this.operation;
    this.publish({ status: "checking" });
    return this.runStart(operation, milestone);
  }

  /** Cancel pending startup or release owned providers before returning to idle. */
  stop(): void {
    const previous = this.simulationState;
    if (isSimulationCanceling(previous) || previous.status === "stopping")
      return;
    if (isSimulationStarting(previous)) {
      this.publish({ status: "canceling" });
      return;
    }
    if (previous.status === "checking") {
      ++this.operation;
      this.publish({ status: "idle" });
      return;
    }
    if (!isSimulationStopRequired(previous)) {
      return;
    }
    const operation = ++this.operation;
    void this.cleanup(operation, previous.position);
  }

  /** Clear a recoverable start error without dismissing a newer native result. */
  dismissStartError(expectedState: SimulationState): void {
    if (
      this.simulationState !== expectedState ||
      !isSimulationDismissibleError(expectedState)
    )
      return;
    ++this.operation;
    ++this.snapshotRequest;
    this.publish({ status: "idle" });
  }

  /** Refresh the app state after native events without overwriting a command in flight. */
  async reconcile(): Promise<void> {
    if (this.listener === undefined || isSimulationBusy(this.simulationState))
      return;
    const operation = this.operation;
    const request = ++this.snapshotRequest;
    try {
      const executor = await this.loadExecutor();
      const snapshot = await executor.getSnapshot();
      if (!this.isFreshSnapshot(operation, request)) return;
      this.applySnapshot(snapshot);
    } catch (error) {
      if (
        this.isFreshSnapshot(operation, request) &&
        (error instanceof NativeContractError ||
          isSimulationRunning(this.simulationState))
      ) {
        this.publish(
          simulationError({
            code: "SIMULATION_UNAVAILABLE",
            origin: "reconciliation",
            mayBeActive: true,
            position: isSimulationStopRequired(this.simulationState)
              ? this.simulationState.position
              : undefined,
          }),
        );
      }
    }
  }

  /** Run readiness and apply in order, and finish cleanup if startup was canceled. */
  private async runStart(
    operation: number,
    milestone: Milestone,
  ): Promise<boolean> {
    let executor: MockLocationExecutor | undefined;
    try {
      executor = await this.loadExecutor();
      if (!(await this.checkReadiness(operation, executor))) return false;
      await this.applyMilestone(operation, executor, milestone);
      return (
        this.isCurrent(operation) && isSimulationRunning(this.simulationState)
      );
    } catch (error) {
      if (!this.isCurrent(operation)) return false;
      if (!isSimulationCanceling(this.simulationState)) {
        this.publish(
          simulationError({
            code: errorCode(error),
            origin: "start",
            mayBeActive: isSimulationStarting(this.simulationState),
          }),
        );
      }
      return false;
    } finally {
      const currentStartWasCanceled =
        this.isCurrent(operation) &&
        isSimulationCanceling(this.simulationState);
      if (executor !== undefined && currentStartWasCanceled) {
        await this.cleanup(operation, undefined, executor);
      }
    }
  }

  /** Prevent a stale or unready operation from applying a location. */
  private async checkReadiness(
    operation: number,
    executor: MockLocationExecutor,
  ): Promise<boolean> {
    const readiness = await executor.checkReadiness();
    if (!this.isCurrent(operation)) return false;
    if (!readiness.ready) {
      this.publish(
        simulationError({
          code: readiness.code,
          origin: "start",
          mayBeActive: false,
        }),
      );
      return false;
    }
    return true;
  }

  /** Apply the searched milestone coordinates only for the operation that requested them. */
  private async applyMilestone(
    operation: number,
    executor: MockLocationExecutor,
    milestone: Milestone,
  ): Promise<void> {
    this.publish({ status: "starting" });
    const result = await executor.start(
      milestone.coordinates.latitude,
      milestone.coordinates.longitude,
    );
    if (
      this.isCurrent(operation) &&
      isSimulationStarting(this.simulationState)
    ) {
      this.applyStartResult(result);
    }
  }

  /** Use native provider ownership to decide whether a failed attempt still needs cleanup. */
  private applyStartResult(result: NativeStartResult): void {
    switch (result.status) {
      case "running":
        this.publish({
          position: positionFromSnapshot(result),
          status: "running",
        });
        break;
      case "error":
        this.publish(
          simulationError({
            code: result.code,
            origin: "start",
            mayBeActive: result.ownsProviders,
          }),
        );
        break;
      case "stopped":
        this.publish(
          simulationError({
            code: "APPLY_FAILED",
            origin: "start",
            mayBeActive: false,
          }),
        );
    }
  }

  /** Keep a failed stop retryable when Android may still own mock providers. */
  private async cleanup(
    operation: number,
    position?: LocationDescriptor,
    executor?: MockLocationExecutor,
  ): Promise<void> {
    if (!this.isCurrent(operation)) return;
    this.publish({ status: "stopping", position });
    try {
      const activeExecutor = executor ?? (await this.loadExecutor());
      const result = await activeExecutor.stop();
      if (!this.isCurrent(operation)) return;
      this.publish(
        result.status === "stopped"
          ? { status: "idle" }
          : simulationError({
              code: result.code,
              origin: "cleanup",
              mayBeActive: result.ownsProviders,
              position,
            }),
      );
    } catch {
      if (this.isCurrent(operation)) {
        this.publish(
          simulationError({
            code: "CLEANUP_FAILED",
            origin: "cleanup",
            mayBeActive: true,
            position,
          }),
        );
      }
    }
  }

  /** Reflect native changes that occurred while the JavaScript consumer was away. */
  private applySnapshot(snapshot: NativeSnapshot): void {
    if (snapshot.status === "running") {
      this.publish({
        position: positionFromSnapshot(snapshot),
        status: "running",
      });
    } else if (snapshot.status === "error") {
      const state = this.simulationState;
      const keepPosition =
        isSimulationStopRequired(state) && !isSimulationCanceling(state);
      this.publish(
        simulationError({
          code: snapshot.code,
          origin: "reconciliation",
          mayBeActive: snapshot.ownsProviders,
          position: keepPosition ? state.position : undefined,
        }),
      );
    } else if (
      snapshot.status === "stopped" &&
      isSimulationStopRequired(this.simulationState)
    ) {
      this.publish({ status: "idle" });
    }
  }

  /** Prevent a superseded command from publishing a result into the current session. */
  private isCurrent(operation: number): boolean {
    return this.operation === operation;
  }

  /** Ensure a reconciliation read still belongs to the current observer and operation. */
  private isFreshSnapshot(operation: number, request: number): boolean {
    return (
      this.listener !== undefined &&
      this.isCurrent(operation) &&
      this.snapshotRequest === request &&
      !isSimulationBusy(this.simulationState)
    );
  }

  /** Update the controller snapshot before notifying its active consumer. */
  private publish(state: SimulationState): void {
    this.simulationState = state;
    this.listener?.(state);
  }
}
