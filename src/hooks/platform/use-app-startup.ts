import { useCallback, useEffect, useRef, useState } from "react";
import * as SplashScreen from "expo-splash-screen";

const MAP_STARTUP_TIMEOUT_MS = 30_000;

export type AppStartupPlatform = string | undefined;
export type StartupStatus = "loading" | "error" | "ready";

export interface AppStartupResult {
  readonly attempt: number;
  readonly status: StartupStatus;
  readonly onReady: () => void;
  readonly onFailure: () => void;
  readonly onLayout: () => void;
  readonly onFallbackLayout: () => void;
  readonly onArtworkReady: () => void;
  readonly retry: () => void;
}
interface StartupState {
  readonly attempt: number;
  readonly status: StartupStatus;
}

/** Coordinate native splash handoff, readiness, and retry for the root UI. */
export function useAppStartup(
  platform: AppStartupPlatform = process.env.EXPO_OS,
): AppStartupResult {
  const nativeSplash = platform !== "web";
  const [state, setState] = useState<StartupState>({
    attempt: 0,
    status: nativeSplash ? "loading" : "ready",
  });
  const [layoutReady, setLayoutReady] = useState(false);
  const splashHidden = useRef(false);
  const { attempt, status } = state;

  const hideSplash = useCallback(
    /** Hand over to the mounted app at most once per native splash. */
    function finishNativeSplash(): void {
      if (nativeSplash && !splashHidden.current) {
        SplashScreen.hide();
        splashHidden.current = true;
      }
    },
    [nativeSplash],
  );
  const settleStartup = useCallback(
    /** Prevent a late attempt from replacing a newer loading or terminal state. */
    function settleActiveAttempt(outcome: "ready" | "error"): void {
      setState(applyOutcome);

      /** Apply the terminal status only when the matching attempt is still loading. */
      function applyOutcome(current: StartupState): StartupState {
        return current.attempt === attempt && current.status === "loading"
          ? { ...current, status: outcome }
          : current;
      }
    },
    [attempt],
  );
  const onReady = useCallback(
    /** Let the ready map release the app's startup view. */
    function reportMapReady(): void {
      settleStartup("ready");
    },
    [settleStartup],
  );
  const onFailure = useCallback(
    /** Keep startup failure visible until the user explicitly retries. */
    function reportMapFailure(): void {
      settleStartup("error");
    },
    [settleStartup],
  );
  const retry = useCallback(
    /** Allocate a new attempt so callbacks from the failed load cannot settle it. */
    function retryAfterFailure(): void {
      setState(beginRetry);

      /** Only the error view can start a fresh load. */
      function beginRetry(current: StartupState): StartupState {
        return current.status === "error"
          ? { attempt: current.attempt + 1, status: "loading" }
          : current;
      }
    },
    [],
  );
  const onLayout = useCallback(
    /** Keep the splash visible until the root can draw the ready state. */
    function recordRootLayout(): void {
      setLayoutReady(true);
    },
    [],
  );
  const onFallbackLayout = useCallback(
    /** Release the splash once the failure view can handle the user's retry. */
    function revealFallback(): void {
      if (status === "error") hideSplash();
    },
    [hideSplash, status],
  );
  const onArtworkReady = useCallback(
    /** Let Android's decoded startup artwork take over before native splash blocks navigator layout. */
    function revealAndroidArtwork(): void {
      if (platform === "android") hideSplash();
    },
    [hideSplash, platform],
  );

  useEffect(
    /** Bound startup waits and cancel the timer once the attempt settles. */
    function scheduleStartupTimeout(): (() => void) | undefined {
      if (status !== "loading") return;
      const timer = setTimeout(onFailure, MAP_STARTUP_TIMEOUT_MS);
      return cancelStartupTimeout;

      /** An old timer must never fail a later load or ready map. */
      function cancelStartupTimeout(): void {
        clearTimeout(timer);
      }
    },
    [onFailure, status],
  );
  useEffect(
    /** Hand off the native splash once the root is able to draw a ready map. */
    function revealReadyLayout(): void {
      if (layoutReady && status === "ready") hideSplash();
    },
    [hideSplash, layoutReady, status],
  );

  return {
    attempt,
    status,
    onReady,
    onFailure,
    onLayout,
    onFallbackLayout,
    onArtworkReady,
    retry,
  };
}
