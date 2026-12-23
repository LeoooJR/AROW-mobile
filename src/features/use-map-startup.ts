import { useEffect, useMemo } from "react";

import type { AppStartupActions } from "@/contexts/app-startup-context";
import { createBasemapStartupAttempt } from "@/components/adapters/map/check-basemap-source";

export type MapStartupInput = AppStartupActions | null;
export type MapStartupResult = (() => void) | undefined;

/** Let native startup wait for both the online map source and a rendered frame. */
export function useMapStartup(startup: MapStartupInput): MapStartupResult {
  const status = startup?.status;
  const onFailure = startup?.onFailure;
  const onReady = startup?.onReady;
  const attempt = useMemo(
    /** Keep each retry's availability check paired with its own readiness callbacks. */
    function prepareAttempt():
      ReturnType<typeof createBasemapStartupAttempt> | undefined {
      return onReady === undefined || onFailure === undefined
        ? undefined
        : createBasemapStartupAttempt({ onReady, onFailure });
    },
    [onReady, onFailure],
  );

  useEffect(
    /** Cancel unfinished metadata requests when startup ends or a retry replaces them. */
    function checkActiveAttempt(): (() => void) | undefined {
      if (
        process.env.EXPO_OS === "web" ||
        status !== "loading" ||
        attempt === undefined
      )
        return;
      const controller = new AbortController();
      void attempt.check(controller.signal);
      return cancelAttempt;

      /** Releasing the current effect invalidates its outstanding availability check. */
      function cancelAttempt(): void {
        controller.abort();
      }
    },
    [attempt, status],
  );

  return status === "loading" ? attempt?.onRendered : undefined;
}
