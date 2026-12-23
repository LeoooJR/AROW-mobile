import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";

import { useToast } from "@/components/adapters/toast";
import ToastMessage from "@/components/composites/toast-message";
import { useSimulation } from "@/features/use-simulation";
import { isAppActive } from "@/utils/app-state";

const TOAST_ID = "simulation-notifications-disabled";
const WARNING_TOP_MARGIN = 80;

/** Show hidden-notification feedback for the current simulation without replaying it on return. */
export default function SimulationNotificationWarning(): null {
  const { notificationWarningId, state } = useSimulation();
  const { show, close } = useToast();
  const latestClose = useRef(close);
  const [appState, setAppState] = useState(AppState.currentState);
  const consumedEvent = useRef(0);

  const dismissWarning = useCallback(
    /** Close only this simulation warning through the current toast provider. */
    function closeWarning(): void {
      latestClose.current(TOAST_ID);
    },
    [],
  );

  useEffect(
    /** Keep an already-presented warning connected to the active toast provider. */
    function updateWarningDismissal(): void {
      latestClose.current = close;
    },
    [close],
  );

  useEffect(
    /** Present new warnings only when the app is in the foreground. */
    function observeAppState(): () => void {
      const subscription = AppState.addEventListener("change", setAppState);
      return stopObservingAppState;

      /** Release the platform subscription when the warning owner unmounts. */
      function stopObservingAppState(): void {
        subscription.remove();
      }
    },
    [],
  );

  useEffect(
    /** Consume each eligible event once and close feedback after a confirmed stop. */
    function reconcileWarning(): void {
      const mayStillBeRunning = state.status === "error" && state.mayBeActive;
      if (mayStillBeRunning) return;

      if (state.status !== "running") {
        consumedEvent.current = notificationWarningId;
        close(TOAST_ID);
        return;
      }

      const alreadyConsumed = consumedEvent.current === notificationWarningId;
      if (alreadyConsumed || !isAppActive(appState)) return;

      consumedEvent.current = notificationWarningId;
      show({
        id: TOAST_ID,
        placement: "top",
        duration: null,
        containerStyle: { marginTop: WARNING_TOP_MARGIN },
        render: renderWarning,
      });

      /** Explain how to stop the active simulation when Android hides its notification. */
      function renderWarning(): ReactElement {
        return (
          <ToastMessage
            severity="warning"
            onDismiss={dismissWarning}
            message="Notifications désactivées. La simulation continue sans rappel dans les notifications. Vous pouvez l’arrêter dans AROW ou consulter les applications actives d’Android."
            testID="simulation-notification-warning"
          />
        );
      }
    },
    [appState, close, dismissWarning, notificationWarningId, show, state],
  );

  useEffect(
    /** Use the current provider to close any outstanding warning on unmount. */
    function dismissWarningOnUnmount(): () => void {
      return dismissWarning;
    },
    [dismissWarning],
  );

  return null;
}
