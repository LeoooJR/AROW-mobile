import { useEffect, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";

import { RealLocationController } from "@/features/real-location/real-location-controller";
import { realLocationSource } from "@/features/real-location/real-location-source";
import type { LocationState } from "@/features/real-location/real-location-state";

export interface UseRealLocationResult {
  readonly openSettings: () => void;
  readonly requestAccess: () => void;
  readonly retry: () => void;
  readonly state: LocationState;
}

/** Tie the location controller to React subscription and platform lifecycle events. */
export function useRealLocation(): UseRealLocationResult {
  const [controller] = useState(
    /** Keep one location controller for the consumer's lifecycle. */
    function createLocationController(): RealLocationController {
      return new RealLocationController(realLocationSource, {
        enabled: process.env.EXPO_OS !== "web",
        initialAppState: AppState.currentState,
      });
    },
  );
  const [state, setState] = useState<LocationState>(controller.state);
  useEffect(
    /** Register the location consumer and the platform events that suspend its watcher. */
    function observeLocationController(): () => void {
      const unsubscribe = controller.subscribe(setState);
      const subscription = AppState.addEventListener(
        "change",
        updateForegroundState,
      );
      return stopObservingLocation;

      /** Reconcile foreground state before the controller accepts further location updates. */
      function updateForegroundState(next: AppStateStatus): void {
        controller.onAppStateChange(next);
      }

      /** Tear down both subscriptions when the consumer unmounts. */
      function stopObservingLocation(): void {
        subscription.remove();
        unsubscribe();
      }
    },
    [controller],
  );
  return {
    openSettings: controller.openSettings,
    requestAccess: controller.requestAccess,
    retry: controller.retry,
    state,
  };
}
