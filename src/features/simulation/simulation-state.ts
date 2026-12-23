import type { LocationDescriptor } from "@/types/location-descriptor";

export type SimulationState =
  | { readonly status: "idle" }
  | { readonly status: "checking" }
  | { readonly status: "starting" }
  | { readonly status: "canceling" }
  | {
      readonly status: "running";
      readonly position: LocationDescriptor;
    }
  | { readonly status: "stopping"; readonly position?: LocationDescriptor }
  | {
      readonly status: "error";
      readonly code: string;
      readonly mayBeActive: boolean;
      readonly origin: "start" | "cleanup" | "reconciliation";
      readonly position?: LocationDescriptor;
    };

type StateWithStatus<Status extends SimulationState["status"]> = Extract<
  SimulationState,
  { readonly status: Status }
>;

/** Keep the displayed fix available while an applied location is being cleaned up. */
export function isSimulationStarted(
  state: SimulationState,
): state is
  | StateWithStatus<"running">
  | (StateWithStatus<"stopping"> & { readonly position: LocationDescriptor }) {
  return (
    state.status === "running" ||
    (state.status === "stopping" && state.position !== undefined)
  );
}

/** Distinguish an applied simulation from requests that are still pending. */
export function isSimulationRunning(
  state: SimulationState,
): state is StateWithStatus<"running"> {
  return state.status === "running";
}

/** Identify the state reached once cleanup has finished. */
export function isSimulationStopped(
  state: SimulationState,
): state is StateWithStatus<"idle"> {
  return state.status === "idle";
}

/** Identify the phase in which native startup can still acquire providers. */
export function isSimulationStarting(
  state: SimulationState,
): state is StateWithStatus<"starting"> {
  return state.status === "starting";
}

/** Recognize a pending stop request that must wait for native startup. */
export function isSimulationCanceling(
  state: SimulationState,
): state is StateWithStatus<"canceling"> {
  return state.status === "canceling";
}

/** Narrow the state before reading failure and provider ownership information. */
export function isSimulationError(
  state: SimulationState,
): state is StateWithStatus<"error"> {
  return state.status === "error";
}

/** Allow dismissal only when a failed start requires no provider cleanup. */
export function isSimulationDismissibleError(
  state: SimulationState,
): state is StateWithStatus<"error"> & {
  readonly origin: "start";
  readonly mayBeActive: false;
} {
  return (
    isSimulationError(state) && state.origin === "start" && !state.mayBeActive
  );
}

const INTERRUPTION_ERROR_CODES: ReadonlySet<string> = new Set([
  "MOCK_PROVIDER_NOT_SELECTED",
  "LOCATION_SERVICES_DISABLED",
  "LOCATION_PERMISSION_REQUIRED",
  "READINESS_CHECK_FAILED",
  "APPLY_FAILED",
]);

/** Separate a lost simulation from reconciliation results that still require cleanup. */
export function isSimulationInterrupted(state: SimulationState): boolean {
  return (
    state.status === "error" &&
    state.origin === "reconciliation" &&
    !state.mayBeActive &&
    INTERRUPTION_ERROR_CODES.has(state.code)
  );
}

/** Keep user actions disabled during native command transitions. */
export function isSimulationBusy(
  state: SimulationState,
): state is StateWithStatus<
  "checking" | "starting" | "canceling" | "stopping"
> {
  return (
    state.status === "checking" ||
    isSimulationStarting(state) ||
    isSimulationCanceling(state) ||
    state.status === "stopping"
  );
}

/** Keep Stop reachable until native ownership is known to be clear. */
export function isSimulationStopRequired(state: SimulationState): state is
  | StateWithStatus<"canceling" | "running" | "stopping">
  | (StateWithStatus<"error"> & {
      readonly mayBeActive: true;
    })
  | (StateWithStatus<"error"> & { readonly origin: "cleanup" }) {
  return (
    isSimulationCanceling(state) ||
    isSimulationRunning(state) ||
    state.status === "stopping" ||
    (isSimulationError(state) &&
      (state.mayBeActive || state.origin === "cleanup"))
  );
}

/** Preserve the recovery path when an error leaves mock provider ownership uncertain. */
export function simulationError({
  code,
  origin,
  mayBeActive,
  position,
}: Pick<
  StateWithStatus<"error">,
  "code" | "origin" | "mayBeActive" | "position"
>): StateWithStatus<"error"> {
  return { code, mayBeActive, origin, position, status: "error" };
}
