import { act, renderHook } from "@testing-library/react-native";

import type { AppStartupActions } from "@/contexts/app-startup-context";
import {
  type BasemapStartupAttempt,
  createBasemapStartupAttempt,
} from "@/components/adapters/map/check-basemap-source";
import { useMapStartup } from "./use-map-startup";

jest.mock(
  "@/components/adapters/map/check-basemap-source",
  /** Control map readiness without a live basemap request. */
  function mockBasemapStartup(): Pick<
    typeof import("@/components/adapters/map/check-basemap-source"),
    "createBasemapStartupAttempt"
  > {
    return {
      createBasemapStartupAttempt: jest.fn(),
    };
  },
);
const createAttempt = jest.mocked(createBasemapStartupAttempt);
/** Provide an observable application startup owner for each independent case. */
function startup(): AppStartupActions {
  return { status: "loading", onFailure: jest.fn(), onReady: jest.fn() };
}
const nativeTest = process.env.EXPO_OS === "web" ? test.skip : test;

beforeEach(prepareStartupAttemptFixture);

/** Give each startup case a fresh availability check and independent render signal. */
function prepareStartupAttemptFixture(): void {
  createAttempt.mockReset();
  createAttempt.mockImplementation(makeAttempt);

  /** Give each map mount independent availability and render observers. */
  function makeAttempt(): jest.Mocked<BasemapStartupAttempt> {
    return {
      check: jest
        .fn<Promise<void>, [AbortSignal]>()
        .mockResolvedValue(undefined),
      onRendered: jest.fn(),
    };
  }
}

test.each([null, "error", "ready"] as const)(
  "inactive startup (%s) initiates no check or render callback",
  skipsMapChecksDuringInactiveStartup,
);

/** Availability checks must only run during the active startup loading phase. */ async function skipsMapChecksDuringInactiveStartup(
  status: "ready" | "error" | null,
): Promise<void> {
  const model = status === null ? null : { ...startup(), status };
  const view = await renderHook(useMapStartup, { initialProps: model });
  expect(view.result.current).toBeUndefined();
  for (const attempt of createAttempt.mock.results) {
    expect(attempt.value.check).not.toHaveBeenCalled();
  }
}

test(
  "loading only starts a check on native platforms",
  loadingOnlyStartsCheckOnNativePlatforms,
);

/** Loading only starts a check on native platforms. */
async function loadingOnlyStartsCheckOnNativePlatforms(): Promise<void> {
  await renderHook(useMapStartup, { initialProps: startup() });
  const attempt = createAttempt.mock.results[0].value;
  expect(attempt.check).toHaveBeenCalledTimes(
    process.env.EXPO_OS === "web" ? 0 : 1,
  );
}

nativeTest(
  "delegates stable render events and startup callbacks to the attempt",
  preservesAttemptThroughIdenticalRender,
);

/** A repeated render with the same startup owner must reuse its network attempt. */
async function preservesAttemptThroughIdenticalRender(): Promise<void> {
  const model = startup();
  const view = await renderHook(useMapStartup, { initialProps: model });
  const attempt = createAttempt.mock.results[0].value;
  expect(createAttempt).toHaveBeenCalledWith({
    onReady: model.onReady,
    onFailure: model.onFailure,
  });
  await act(reportRenderedFrame);
  expect(attempt.onRendered).toHaveBeenCalledTimes(1);
  await view.rerender(model);
  expect(view.result.current).toBe(attempt.onRendered);
  expect(createAttempt).toHaveBeenCalledTimes(1);
  expect(attempt.check).toHaveBeenCalledTimes(1);

  /** Send a completed native frame through the hook's current attempt. */
  async function reportRenderedFrame(): Promise<void> {
    view.result.current?.();
  }
}

nativeTest("unmount cancels the attempt's request", abortsAttemptOnUnmount);

/** Close a pending request when the map owner disappears. */
async function abortsAttemptOnUnmount(): Promise<void> {
  const model = startup();
  const view = await renderHook(useMapStartup, { initialProps: model });
  const attempt = createAttempt.mock.results[0].value;
  const signal: AbortSignal = attempt.check.mock.calls[0][0];
  expect(signal.aborted).toBe(false);
  await view.unmount();
  expect(signal.aborted).toBe(true);
}

nativeTest.each(["error", "ready"] as const)(
  "startup %s cancels its outstanding request",
  abortsAttemptOnTerminalStartupStatus,
);

/** An inactive startup must give up its map attempt and any render callback. */
async function abortsAttemptOnTerminalStartupStatus(
  status: "error" | "ready",
): Promise<void> {
  const model = startup();
  const view = await renderHook(useMapStartup, { initialProps: model });
  const attempt = createAttempt.mock.results[0].value;
  const signal: AbortSignal = attempt.check.mock.calls[0][0];
  await view.rerender({ ...model, status });
  expect(signal.aborted).toBe(true);
  expect(view.result.current).toBeUndefined();
}

nativeTest(
  "retry remounts with a fresh attempt and signal",
  remountsAfterRetry,
);

/** A retry starts new network work even when its startup callbacks are the same. */
async function remountsAfterRetry(): Promise<void> {
  const model = startup();
  const first = await renderHook(useMapStartup, { initialProps: model });
  const old = createAttempt.mock.results[0].value;
  const oldSignal: AbortSignal = old.check.mock.calls[0][0];
  await first.unmount();
  const retry = await renderHook(useMapStartup, { initialProps: model });
  const current = createAttempt.mock.results[1].value;
  expect(oldSignal.aborted).toBe(true);
  expect(current).not.toBe(old);
  expect(current.check.mock.calls[0][0].aborted).toBe(false);
  expect(retry.result.current).toBe(current.onRendered);
}

nativeTest(
  "changed attempt callbacks abort the previous check and create a fresh attempt",
  restartsWithNewStartupCallbacks,
);

/** Discard a request when its callbacks belong to a superseded owner. */
async function restartsWithNewStartupCallbacks(): Promise<void> {
  const view = await renderHook(useMapStartup, { initialProps: startup() });
  const old = createAttempt.mock.results[0].value;
  await view.rerender(startup());
  const current = createAttempt.mock.results[1].value;
  expect(old.check.mock.calls[0][0].aborted).toBe(true);
  expect(current).not.toBe(old);
  expect(current.check).toHaveBeenCalledTimes(1);
}
