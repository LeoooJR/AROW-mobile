"use client";

import type { ReactElement } from "react";
import { OverlayProvider } from "@gluestack-ui/core/overlay/creator";
import { ToastProvider } from "@gluestack-ui/core/toast/creator";
import { useCallback, useEffect, useLayoutEffect } from "react";

import { applyColorMode } from "./script";
import type { GluestackUIProviderProps } from "./types";

export type { GluestackColorMode, GluestackUIProviderProps } from "./types";

const useSafeLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Apply the app's color mode at the provider boundary before styled descendants render. */
export function GluestackUIProvider({
  children,
  mode = "system",
}: GluestackUIProviderProps): ReactElement {
  const handleMediaQuery = useCallback(
    /** Keep the hydrated theme in sync with changes to the system appearance. */
    function followSystemColorMode(event: MediaQueryListEvent): void {
      applyColorMode(event.matches ? "dark" : "light");
    },
    [],
  );

  useSafeLayoutEffect(
    /** Apply explicit preferences after mount or a change to the selected mode. */
    function applyExplicitColorMode(): void {
      if (mode !== "system") applyColorMode(mode);
    },
    [mode],
  );

  useSafeLayoutEffect(
    /** Subscribe to system appearance only while it owns the current preference. */
    function observeSystemColorMode(): (() => void) | undefined {
      if (mode !== "system") return;

      const media = window.matchMedia("(prefers-color-scheme: dark)");
      media.addEventListener("change", handleMediaQuery);
      return stopObservingColorMode;

      /** Prevent a system update from overwriting an explicit mode after switching. */
      function stopObservingColorMode(): void {
        media.removeEventListener("change", handleMediaQuery);
      }
    },
    [handleMediaQuery, mode],
  );

  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: `(${applyColorMode.toString()})('${mode}')`,
        }}
        suppressHydrationWarning
      />
      <OverlayProvider>
        <ToastProvider>{children}</ToastProvider>
      </OverlayProvider>
    </>
  );
}
