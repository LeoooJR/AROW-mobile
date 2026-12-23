import { advanceReactTimers } from "@/tests/advance-react-timers";
import { act, renderHook } from "@testing-library/react-native";
import { Milestone } from "@arow/contract/domain/milestone";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import type { MapViewport } from "@/types/map-viewport";
import type { RailwayReferenceModel } from "./railway-reference/context";
import { useRailwayReference } from "./use-railway-reference";
import { useVisibleMilestones } from "./use-visible-milestones";

jest.mock("./use-railway-reference");
const find = jest.fn<
  ReturnType<RailwayReferenceModel["findVisibleMilestones"]>,
  Parameters<RailwayReferenceModel["findVisibleMilestones"]>
>();
const viewport: MapViewport = { bounds: [4, 45, 5, 46], zoom: 14 };
const point = new Milestone({
  id: new MilestoneId(new RailwaySectionId("001000", 1), 100),
  label: "000+100",
  coordinates: { latitude: 45.5, longitude: 4.5 },
});

beforeEach(prepareViewportLookupFixture);

/** Make the viewport debounce deterministic while each railway lookup stays independent. */
function prepareViewportLookupFixture(): void {
  jest.useFakeTimers();
  jest.mocked(useRailwayReference).mockReturnValue({
    findVisibleMilestones: find,
    findMilestoneNeighbours: jest.fn(),
    findRailwayMilestoneBounds: jest.fn(),
    milestoneSearch: {
      findMilestone: jest.fn(),
      loadRailways: jest.fn(),
      state: { status: "idle" },
    },
  });
  find.mockReset();
  find.mockResolvedValue([point]);
}
afterEach(restoreViewportTimers);

/** Keep fake viewport timers from affecting subsequent tests. */
function restoreViewportTimers(): void {
  jest.useRealTimers();
}

test(
  "normalizes wrapped bounds before calling the reference provider",
  normalizesWrappedBoundsBeforeCallingReferenceProvider,
);

/** Normalizes wrapped bounds before calling the reference provider. */
async function normalizesWrappedBoundsBeforeCallingReferenceProvider(): Promise<void> {
  await renderHook(useVisibleMilestones, {
    initialProps: {
      viewport: { bounds: [179, -1, 181, 1], zoom: 15 },
      visible: true,
    },
  });
  await advanceReactTimers(151);
  expect(find).toHaveBeenCalledWith([179, -1, -179, 1], 1);
}

test(
  "cancels a queued request when the hook unmounts",
  cancelsQueuedRequestWhenHookUnmounts,
);

/** Cancels a queued request when the hook unmounts. */
async function cancelsQueuedRequestWhenHookUnmounts(): Promise<void> {
  const view = await renderHook(useVisibleMilestones, {
    initialProps: { viewport, visible: true },
  });
  await view.unmount();
  await advanceReactTimers(151);
  expect(find).not.toHaveBeenCalled();
}

test(
  "does not load the whole reference before a visible marker viewport exists",
  doesNotLoadWholeReferenceBeforeVisibleMarkerViewportExists,
);

/** Does not load the whole reference before a visible marker viewport exists. */
async function doesNotLoadWholeReferenceBeforeVisibleMarkerViewportExists(): Promise<void> {
  const view = await renderHook(useVisibleMilestones, {
    initialProps: { viewport: undefined, visible: true },
  });
  await advanceReactTimers(200);
  expect(find).not.toHaveBeenCalled();
  await view.rerender({ viewport: { ...viewport, zoom: 9 }, visible: true });
  await advanceReactTimers(200);
  expect(find).not.toHaveBeenCalled();
  await view.rerender({ viewport, visible: true });
  await advanceReactTimers(151);
  expect(view.result.current).toEqual([point]);
  expect(find).toHaveBeenCalledWith(viewport.bounds, 100);
  await view.rerender({ viewport, visible: false });
  expect(view.result.current).toEqual([]);
}

test(
  "debounces camera changes and ignores late results for obsolete views",
  debouncesCameraChangesAndIgnoresLateResultsForObsoleteViews,
);

/** Debounces camera changes and ignores late results for obsolete views. */
async function debouncesCameraChangesAndIgnoresLateResultsForObsoleteViews(): Promise<void> {
  const { promise: pendingMilestones, resolve: finish } =
    Promise.withResolvers<readonly Milestone[]>();
  find.mockReturnValueOnce(pendingMilestones);
  const view = await renderHook(useVisibleMilestones, {
    initialProps: { viewport, visible: true },
  });
  await advanceReactTimers(151);
  await view.rerender({
    viewport: { bounds: [5, 45, 6, 46], zoom: 14 },
    visible: true,
  });
  await view.rerender({
    viewport: { bounds: [6, 45, 7, 46], zoom: 14 },
    visible: true,
  });
  find.mockResolvedValueOnce([]);
  await advanceReactTimers(151);
  expect(find).toHaveBeenCalledTimes(2);
  await act(async () => finish([point]));
  expect(view.result.current).toEqual([]);
}

test(
  "a failed request clears stale points without failing basemap startup",
  aFailedRequestClearsStalePointsWithoutFailingBasemapStartup,
);

/** A failed request clears stale points without failing basemap startup. */
async function aFailedRequestClearsStalePointsWithoutFailingBasemapStartup(): Promise<void> {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  try {
    find.mockRejectedValueOnce(new Error("unavailable"));
    const view = await renderHook(useVisibleMilestones, {
      initialProps: { viewport, visible: true },
    });
    await advanceReactTimers(151);
    expect(view.result.current).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      "Unable to load visible railway points",
      expect.any(Error),
    );
  } finally {
    warn.mockRestore();
  }
}

test(
  "changes SQL precision at zoom thresholds and ignores a pending finer result",
  changesSQLPrecisionAtZoomThresholdsAndIgnoresPendingFinerResult,
);

/** Changes SQL precision at zoom thresholds and ignores a pending finer result. */
async function changesSQLPrecisionAtZoomThresholdsAndIgnoresPendingFinerResult(): Promise<void> {
  const { promise: pendingMilestones, resolve: finish } =
    Promise.withResolvers<readonly Milestone[]>();
  find.mockReturnValueOnce(pendingMilestones);
  const view = await renderHook(useVisibleMilestones, {
    initialProps: { viewport: { ...viewport, zoom: 15 }, visible: true },
  });
  await advanceReactTimers(151);
  expect(find).toHaveBeenLastCalledWith(viewport.bounds, 1);
  for (const [zoom, interval] of [
    [14, 100],
    [12, 500],
    [10, 1000],
  ]) {
    find.mockResolvedValueOnce([]);
    await view.rerender({ viewport: { ...viewport, zoom }, visible: true });
    await advanceReactTimers(151);
    expect(find).toHaveBeenLastCalledWith(viewport.bounds, interval);
  }
  await act(async () => finish([point]));
  expect(view.result.current).toEqual([]);
  await view.rerender({
    viewport: { ...viewport, zoom: 9.999 },
    visible: true,
  });
  await advanceReactTimers(151);
  expect(find).toHaveBeenCalledTimes(4);
  expect(view.result.current).toEqual([]);
}
