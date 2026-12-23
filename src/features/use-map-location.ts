import { useCallback, useEffect, useRef, useState } from "react";

import type { Milestone } from "@arow/contract/domain/milestone";
import {
  isSimulationStopRequired,
  isSimulationStarted,
  isSimulationStopped,
  isSimulationRunning,
  isSimulationError,
  isSimulationDismissibleError,
  isSimulationInterrupted,
  type SimulationState,
} from "@/features/simulation/simulation-state";
import { useSimulation } from "@/features/use-simulation";
import {
  useRealLocation,
  type UseRealLocationResult,
} from "@/features/use-real-location";
import {
  getRetainedPosition,
  type LocationState,
} from "@/features/real-location/real-location-state";
import type { LocationDescriptor } from "@/types/location-descriptor";

type LocationAction = Pick<
  UseRealLocationResult,
  "openSettings" | "requestAccess" | "retry"
>;

/** Choose a location recovery action that fits both the device state and the current simulation. */
function locationAction(
  state: LocationState,
  simulation: SimulationState,
  actions: LocationAction,
): (() => void) | undefined {
  const permissionRecovery =
    isSimulationError(simulation) &&
    simulation.code === "LOCATION_PERMISSION_REQUIRED";
  if (!isSimulationStopped(simulation) && !permissionRecovery) return undefined;
  switch (state.status) {
    case "permissionRequired":
      return actions.requestAccess;
    case "denied":
      return state.canAskAgain ? actions.requestAccess : actions.openSettings;
    case "servicesDisabled":
    case "error":
      return actions.retry;
    default:
      return undefined;
  }
}

/** Give the applied simulation fix precedence over the live position while it is active. */
function displayedPosition(
  state: LocationState,
  simulation: SimulationState,
): LocationDescriptor | undefined {
  if (isSimulationStarted(simulation)) {
    return simulation.position;
  }
  return getRetainedPosition(state);
}

export interface MapLocationModel {
  readonly canSelectSimulationTarget: boolean;
  readonly currentLocation?: LocationDescriptor;
  readonly onCenter?: () => void;
  readonly onLocationAction?: () => void;
  readonly onSimulationPress: () => void;
  readonly recenterRequest: number;
  readonly showSimulationAction: boolean;
  readonly simulation: SimulationState;
  readonly state: LocationState;
}

/** Adapt device location and simulation ownership to the map's display and controls. */
export function useMapLocation(
  selectedMilestone?: Milestone,
): MapLocationModel {
  const { openSettings, requestAccess, retry, state } = useRealLocation();
  const {
    dismissStartError,
    start,
    state: simulationState,
    stop,
  } = useSimulation();
  const [recenterRequest, setRecenterRequest] = useState(0);
  const simulationWasRunning = useRef(false);
  const closedStartError =
    selectedMilestone === undefined &&
    isSimulationDismissibleError(simulationState);
  const simulation: SimulationState = closedStartError
    ? { status: "idle" }
    : simulationState;
  const stopRequired = isSimulationStopRequired(simulation);
  const hasSimulatedPosition = isSimulationStarted(simulation);
  const running = isSimulationRunning(simulation);
  const stopped = isSimulationStopped(simulation);
  const interrupted = isSimulationInterrupted(simulation);
  const recenter = useCallback(
    /** Issue a fresh camera request even if the latest coordinates have not changed. */
    function recenterMap(): void {
      setRecenterRequest(nextRecenterRequest);

      /** Distinguish repeated camera requests at the same coordinates. */
      function nextRecenterRequest(current: number): number {
        return current + 1;
      }
    },
    [],
  );
  const onSimulationPress = useCallback(
    /** Give cleanup precedence over starting a selected milestone. */
    function applySimulationAction(): void {
      if (stopRequired) stop();
      else if (selectedMilestone !== undefined) start(selectedMilestone);
    },
    [stopRequired, selectedMilestone, start, stop],
  );

  useEffect(
    /** A dismissed target can clear its failed start if no cleanup is required. */
    function clearClosedTargetFailure(): void {
      if (closedStartError) dismissStartError(simulationState);
    },
    [closedStartError, dismissStartError, simulationState],
  );

  useEffect(
    /** Refresh the live fix once a running simulation stops or is interrupted. */
    function resumeLiveLocation(): void {
      if (running) {
        simulationWasRunning.current = true;
      } else if ((stopped || interrupted) && simulationWasRunning.current) {
        simulationWasRunning.current = false;
        retry();
      }
    },
    [interrupted, retry, running, stopped],
  );

  const canRecenter =
    hasSimulatedPosition ||
    state.status === "connected" ||
    state.status === "mocked";

  return {
    canSelectSimulationTarget:
      isSimulationStopped(simulationState) ||
      isSimulationDismissibleError(simulationState) ||
      isSimulationInterrupted(simulationState),
    currentLocation: displayedPosition(state, simulation),
    onCenter: canRecenter ? recenter : undefined,
    onLocationAction: locationAction(state, simulation, {
      openSettings,
      requestAccess,
      retry,
    }),
    onSimulationPress,
    recenterRequest,
    showSimulationAction: selectedMilestone !== undefined || stopRequired,
    simulation,
    state,
  };
}
