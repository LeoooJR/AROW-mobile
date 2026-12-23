import { advanceReactTimers } from "@/tests/advance-react-timers";
import { act, renderHook } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";

import { useAppStartup } from "./use-app-startup";

jest.mock(
  "expo-splash-screen",
  /** Observe when startup releases the splash without invoking Android drawing. */
  function mockSplashScreen(): Pick<
    typeof import("expo-splash-screen"),
    "hide"
  > {
    return { hide: jest.fn() };
  },
);

describe("application startup", registerApplicationStartupTests);

/** Verify splash handoff and retries independently from the renderer. */
function registerApplicationStartupTests(): void {
  test(
    "Android decoded artwork releases native drawing before navigator layout",
    androidDecodedArtworkReleasesNativeDrawingBeforeNavigatorLayout,
  );

  /** Android decoded artwork releases native drawing before navigator layout. */
  async function androidDecodedArtworkReleasesNativeDrawingBeforeNavigatorLayout(): Promise<void> {
    const view = await renderHook(useAppStartup, { initialProps: "android" });
    await act(view.result.current.onArtworkReady);
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
    expect(view.result.current.status).toBe("loading");
    await act(async () => {
      view.result.current.onLayout();
      view.result.current.onReady();
    });
    expect(view.result.current.status).toBe("ready");
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  }
  beforeEach(prepareSplashTimingFixture);

  /** Use independent fake timing for each splash handoff and startup timeout. */
  function prepareSplashTimingFixture(): void {
    jest.useFakeTimers();
    jest.clearAllMocks();
  }
  afterEach(restoreStartupTimers);

  /** Prevent a simulated startup clock from leaking into later cases. */
  function restoreStartupTimers(): void {
    jest.useRealTimers();
  }

  test(
    "waits for both the map and application layout, then hides only once",
    waitsForBothMapAndApplicationLayoutThenHidesOnlyOnce,
  );

  /** Waits for both the map and application layout, then hides only once. */
  async function waitsForBothMapAndApplicationLayoutThenHidesOnlyOnce(): Promise<void> {
    const view = await renderHook(useAppStartup);
    await act(view.result.current.onReady);
    expect(SplashScreen.hide).not.toHaveBeenCalled();
    await act(view.result.current.onLayout);
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
    await act(async () => {
      view.result.current.onReady();
      view.result.current.onFailure();
      jest.advanceTimersByTime(30_000);
    });
    expect(view.result.current.status).toBe("ready");
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  }

  test(
    "layout alone does not dismiss the splash",
    layoutAloneDoesNotDismissSplash,
  );

  /** Layout alone does not dismiss the splash. */
  async function layoutAloneDoesNotDismissSplash(): Promise<void> {
    const view = await renderHook(useAppStartup);
    await act(view.result.current.onLayout);
    expect(SplashScreen.hide).not.toHaveBeenCalled();
    await act(view.result.current.onReady);
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  }

  test(
    "timeout reveals an error only after its fallback has laid out",
    timeoutRevealsErrorOnlyAfterItsFallbackHasLaidOut,
  );

  /** Timeout reveals an error only after its fallback has laid out. */
  async function timeoutRevealsErrorOnlyAfterItsFallbackHasLaidOut(): Promise<void> {
    const view = await renderHook(useAppStartup);
    await advanceReactTimers(29_999);
    expect(view.result.current.status).toBe("loading");
    await advanceReactTimers(1);
    expect(view.result.current.status).toBe("error");
    expect(SplashScreen.hide).not.toHaveBeenCalled();
    await act(view.result.current.onFallbackLayout);
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  }

  test(
    "retry ignores previous attempt callbacks and gets a fresh timeout",
    retryIgnoresPreviousAttemptCallbacksAndGetsFreshTimeout,
  );

  /** Retry ignores previous attempt callbacks and gets a fresh timeout. */
  async function retryIgnoresPreviousAttemptCallbacksAndGetsFreshTimeout(): Promise<void> {
    const view = await renderHook(useAppStartup);
    const oldReady = view.result.current.onReady;
    const oldFailure = view.result.current.onFailure;
    await act(async () => {
      view.result.current.onLayout();
      view.result.current.onFailure();
    });
    await act(view.result.current.onFallbackLayout);
    await act(view.result.current.retry);
    expect(view.result.current.attempt).toBe(1);
    await act(async () => {
      oldReady();
      oldFailure();
    });
    expect(view.result.current.status).toBe("loading");
    await act(view.result.current.onReady);
    expect(view.result.current.status).toBe("ready");
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  }

  test("unmount clears the startup timeout", unmountClearsStartupTimeout);

  /** Unmount clears the startup timeout. */
  async function unmountClearsStartupTimeout(): Promise<void> {
    const schedule = jest.spyOn(global, "setTimeout");
    const cancel = jest.spyOn(global, "clearTimeout");
    const view = await renderHook(useAppStartup);
    const timerIndex = schedule.mock.calls.findIndex(
      (call) => call[1] === 30_000,
    );
    expect(timerIndex).toBeGreaterThanOrEqual(0);
    const timer = schedule.mock.results[timerIndex].value;
    await view.unmount();
    expect(cancel).toHaveBeenCalledWith(timer);
    schedule.mockRestore();
    cancel.mockRestore();
  }

  test(
    "web startup uses no native splash or loading timeout",
    webStartupUsesNoNativeSplashOrLoadingTimeout,
  );

  /** Web startup uses no native splash or loading timeout. */
  async function webStartupUsesNoNativeSplashOrLoadingTimeout(): Promise<void> {
    const view = await renderHook(useAppStartup, { initialProps: "web" });
    await act(view.result.current.onLayout);
    expect(view.result.current.status).toBe("ready");
    expect(SplashScreen.hide).not.toHaveBeenCalled();
  }

  test(
    "Android hands off to in-app loading before waiting for MapLibre to render",
    androidHandsOffToInAppLoadingBeforeWaitingForMapLibreToRender,
  );

  /** Android hands off to in-app loading before waiting for MapLibre to render. */
  async function androidHandsOffToInAppLoadingBeforeWaitingForMapLibreToRender(): Promise<void> {
    const view = await renderHook(useAppStartup, { initialProps: "android" });
    expect(SplashScreen.hide).not.toHaveBeenCalled();
    await act(view.result.current.onLayout);
    expect(SplashScreen.hide).not.toHaveBeenCalled();
    await act(view.result.current.onArtworkReady);
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
    expect(view.result.current.status).toBe("loading");
    await act(view.result.current.onReady);
    expect(view.result.current.status).toBe("ready");
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  }
}
