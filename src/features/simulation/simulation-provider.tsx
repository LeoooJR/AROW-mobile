import {
  type ReactElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus } from "react-native";

import { isAppActive } from "@/utils/app-state";

import type { Milestone } from "@arow/contract/domain/milestone";
import {
  SimulationContext,
  type SimulationModel,
} from "@/features/simulation/simulation-context";
import { SimulationController } from "@/features/simulation/simulation-controller";
import { getMockLocationExecutor } from "@/features/simulation/mock-location";
import { prepareSimulationNotifications } from "@/features/simulation/simulation-notifications";
import {
  isSimulationDismissibleError,
  isSimulationRunning,
  type SimulationState,
} from "@/features/simulation/simulation-state";

export interface SimulationProviderProps {
  readonly children: ReactNode;
}

const SIMULATION_RECONCILIATION_INTERVAL_MS = 2_000;
const DISMISSIBLE_START_ERROR_DURATION_MS = 5_000;

/** Keep simulator ownership above route consumers and reconcile after platform changes. */
export default function SimulationProvider({
  children,
}: SimulationProviderProps): ReactElement {
  const [controller] = useState(createSimulationController);
  const [notificationWarningId, setNotificationWarningId] = useState(0);
  const notificationAttempt = useRef(0);

  const invalidateNotificationAttempt = useCallback(
    /** Make any pending notification result from an earlier request obsolete. */
    function advanceNotificationAttempt(): number {
      return ++notificationAttempt.current;
    },
    [],
  );
  const { state, mounted } = useSimulationObservation(
    controller,
    invalidateNotificationAttempt,
  );

  const start = useCallback(
    /** Prepare Android notification feedback only after this start is applied. */
    function startSelectedMilestone(milestone: Milestone): void {
      const completion = controller.start(milestone);
      if (completion === undefined) return;
      const attempt = invalidateNotificationAttempt();
      void verifyAppliedNotification();

      /** A delayed permission response only belongs to the currently running simulation. */
      function isCurrent(): boolean {
        return (
          mounted.current &&
          attempt === notificationAttempt.current &&
          isSimulationRunning(controller.state)
        );
      }

      /** Warn when an applied simulation has no confirmed notification that exposes Stop. */
      async function verifyAppliedNotification(): Promise<void> {
        const started = await completion;
        if (!started || !isCurrent()) return;

        try {
          const { notificationVisible } =
            await prepareSimulationNotifications(isCurrent);
          if (notificationVisible) return;
        } catch {
          if (isCurrent())
            console.warn(
              "Could not verify visibility of the simulation notification",
            );
        }
        if (isCurrent()) setNotificationWarningId(nextWarningId);
      }
    },
    [controller, invalidateNotificationAttempt, mounted],
  );
  const stop = useCallback(
    /** Retire pending notification preparation before stopping the active simulation. */
    function stopSimulation(): void {
      invalidateNotificationAttempt();
      controller.stop();
    },
    [controller, invalidateNotificationAttempt],
  );
  const dismissStartError = useCallback(
    /** Let the corresponding route dismiss only the failed start it currently displays. */
    function dismissExpectedStartFailure(expectedState: SimulationState): void {
      controller.dismissStartError(expectedState);
    },
    [controller],
  );

  const value = useMemo<SimulationModel>(
    /** Keep the context stable while no command, warning, or applied state has changed. */
    function buildSimulationModel(): SimulationModel {
      return { dismissStartError, notificationWarningId, start, state, stop };
    },
    [dismissStartError, notificationWarningId, start, state, stop],
  );

  return (
    <SimulationContext.Provider value={value}>
      {children}
    </SimulationContext.Provider>
  );
}

/** Create one simulator owner per provider without eagerly loading the Android bridge. */
function createSimulationController(): SimulationController {
  return new SimulationController(getMockLocationExecutor);
}

interface SimulationObservation {
  readonly state: SimulationState;
  readonly mounted: Readonly<RefObject<boolean>>;
}

/** Reconcile native state throughout the provider lifetime and retire temporary recovery messages. */
function useSimulationObservation(
  controller: SimulationController,
  invalidateNotificationAttempt: () => number,
): SimulationObservation {
  const mounted = useRef(false);
  const [state, setState] = useState<SimulationState>(controller.state);
  const running = isSimulationRunning(state);

  useEffect(
    /** Subscribe to local transitions and reconcile after Android can have changed state independently. */
    function observeSimulationLifetime(): () => void {
      mounted.current = true;
      const unsubscribe = controller.subscribe(setState);
      void controller.reconcile();
      const listener = AppState.addEventListener(
        "change",
        reconcileOnForeground,
      );
      return stopObservingSimulation;

      /** Refresh the route state when the app returns to the foreground. */
      function reconcileOnForeground(next: AppStateStatus): void {
        if (isAppActive(next)) void controller.reconcile();
      }

      /** Invalidate pending feedback before releasing the provider's subscriptions. */
      function stopObservingSimulation(): void {
        mounted.current = false;
        invalidateNotificationAttempt();
        listener.remove();
        unsubscribe();
      }
    },
    [controller, invalidateNotificationAttempt],
  );

  useEffect(
    /** Observe native interruptions while they can affect a running session. */
    function monitorRunningSimulation(): (() => void) | undefined {
      if (!running) return;
      const timer = setInterval(
        reconcileRunningSimulation,
        SIMULATION_RECONCILIATION_INTERVAL_MS,
      );
      return cancelReconciliation;

      /** Accept platform updates even when no React event has been emitted. */
      function reconcileRunningSimulation(): void {
        void controller.reconcile();
      }

      /** Release the polling timer once the simulation stops or observation ends. */
      function cancelReconciliation(): void {
        clearInterval(timer);
      }
    },
    [controller, running],
  );

  useEffect(
    /** Expire only startup errors the user can safely dismiss. */
    function scheduleStartFailureDismissal(): (() => void) | undefined {
      if (!isSimulationDismissibleError(state)) return;
      const timer = setTimeout(
        dismissExpiredStartError,
        DISMISSIBLE_START_ERROR_DURATION_MS,
      );
      return cancelStartFailureDismissal;

      /** Pass the expected error so a timer cannot hide a newer result. */
      function dismissExpiredStartError(): void {
        controller.dismissStartError(state);
      }

      /** Retire the timer when this error is no longer the current state. */
      function cancelStartFailureDismissal(): void {
        clearTimeout(timer);
      }
    },
    [controller, state],
  );

  return { state, mounted };
}

/** Give each missing-notification warning an identity independent of native snapshots. */
function nextWarningId(current: number): number {
  return current + 1;
}
