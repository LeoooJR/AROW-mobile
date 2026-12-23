import { waitForMockCalls } from "@/tests/wait-for-mock-calls";
import { act, renderHook } from "@testing-library/react-native";
import type { NativeSyntheticEvent } from "react-native";
import type { PressEvent } from "@maplibre/maplibre-react-native";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { Milestone } from "@arow/contract/domain/milestone";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { Railway } from "@arow/contract/domain/railway";
import type { MapFeature } from "@/types/map-feature";
import type { FeatureQueryMap } from "./feature-picker";
import { useMapFeaturePress } from "./use-feature-press";

const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("001000", 1), 1000),
  label: "001+000",
  coordinates: { longitude: 4, latitude: 45 },
});
const event = {
  nativeEvent: { point: [100, 100], lngLat: [4, 45] },
} as NativeSyntheticEvent<PressEvent>;
type Options = Parameters<typeof useMapFeaturePress>[0];
type SelectionObserver = jest.Mock<void, [MapFeature]>;

/** Supply a native map whose outstanding hit can be resolved after its viewport changes. */
function prepareFeaturePressFixture(): {
  native: jest.Mocked<FeatureQueryMap>;
  options: Options & { onFeaturePress: SelectionObserver };
  completeHit: () => Promise<void>;
} {
  const { promise, resolve } = Promise.withResolvers<GeoJSON.Feature[]>();
  const native: jest.Mocked<FeatureQueryMap> = {
    getZoom: jest.fn().mockResolvedValue(15),
    project: jest.fn().mockResolvedValue([100, 100]),
    queryRenderedFeatures: jest.fn().mockReturnValue(promise),
  };
  const options = {
    map: { current: native },
    ready: { current: true },
    onFeaturePress: jest.fn<void, [MapFeature]>(),
    visibility: { milestone: true, railway: true },
    railwayAvailable: true,
    milestoneData: [milestone],
    railwayData: "file:///railways.geojson",
  } satisfies Options;
  return { native, options, completeHit };

  /** Finish a renderer query and flush the selection effect within the test's React boundary. */
  async function completeHit(): Promise<void> {
    await act(resolveMilestone);
  }

  /** Return the fixture's recorded point as the renderer's hit result. */
  function resolveMilestone(): void {
    resolve([milestone.toGeoJSON()]);
  }
}

/** Deliver the same native tap while letting each test control when its renderer query completes. */
async function pressMap(
  onPress: ReturnType<typeof useMapFeaturePress>["onPress"],
): Promise<void> {
  await act(dispatchPress);

  /** Send the renderer-shaped event through the hook's current press handler. */
  function dispatchPress(): void {
    onPress(event);
  }
}

test(
  "emits a single validated feature after native hit testing",
  emitsSingleValidatedFeatureAfterNativeHitTesting,
);

/** Emits a single validated feature after native hit testing. */
async function emitsSingleValidatedFeatureAfterNativeHitTesting(): Promise<void> {
  const { options, completeHit } = prepareFeaturePressFixture();
  const view = await renderHook(useMapFeaturePress, { initialProps: options });
  await pressMap(view.result.current.onPress);
  await completeHit();
  await waitForMockCalls(options.onFeaturePress, 1);
  expect(options.onFeaturePress).toHaveBeenCalledWith(
    expect.objectContaining({ id: milestone.id }),
  );
}

test.each([
  "camera",
  "selection",
  "visibility",
  "source",
  "style",
  "unmount",
] as const)(
  "ignores results invalidated by %s",
  discardsInvalidatedFeatureResults,
);

/** Viewport and data changes must invalidate outstanding native feature queries. */ async function discardsInvalidatedFeatureResults(
  reason:
    "visibility" | "camera" | "selection" | "source" | "style" | "unmount",
): Promise<void> {
  const { options, completeHit } = prepareFeaturePressFixture();
  const view = await renderHook(useMapFeaturePress, {
    initialProps: options,
  });
  await pressMap(view.result.current.onPress);
  if (reason === "camera") view.result.current.invalidate();
  if (reason === "selection")
    await view.rerender({
      ...options,
      selectedFeature: milestone,
    });
  if (reason === "visibility")
    await view.rerender({
      ...options,
      visibility: { milestone: false, railway: true },
    });
  if (reason === "source")
    await view.rerender({ ...options, milestoneData: [] });
  if (reason === "style") options.ready.current = false;
  if (reason === "unmount") await view.unmount();
  await completeHit();
  expect(options.onFeaturePress).not.toHaveBeenCalled();
}

test(
  "only the newest tap can change selection",
  onlyNewestTapCanChangeSelection,
);

/** Only the newest tap can change selection. */
async function onlyNewestTapCanChangeSelection(): Promise<void> {
  const { options, native, completeHit } = prepareFeaturePressFixture();
  const view = await renderHook(useMapFeaturePress, { initialProps: options });
  await pressMap(view.result.current.onPress);
  native.queryRenderedFeatures.mockResolvedValueOnce([milestone.toGeoJSON()]);
  await pressMap(view.result.current.onPress);
  await waitForMockCalls(options.onFeaturePress, 1);
  await completeHit();
  expect(options.onFeaturePress).toHaveBeenCalledTimes(1);
}

test.each([
  {
    name: "another milestone",
    selectedFeature: new Milestone({
      id: new MilestoneId(milestone.id.sectionId, 2000),
      label: "002+000",
      coordinates: milestone.coordinates,
    }),
  },
  {
    name: "a railway section",
    selectedFeature: new Railway({
      code: "001000",
      name: "Line",
      sections: [{ sectionRank: 2, geometry: { status: "absent" } }],
    }).sections[0],
  },
  { name: "cleared selection", selectedFeature: undefined },
])(
  "ignores a pending hit after switching to $name",

  /** A hit from the old selection must not replace the current railway feature. */
  async function dropsHitAfterSelectionChanges({
    selectedFeature,
  }: {
    readonly selectedFeature: MapFeature | undefined;
  }): Promise<void> {
    const { options, completeHit } = prepareFeaturePressFixture();
    const view = await renderHook(useMapFeaturePress, {
      initialProps: { ...options, selectedFeature: milestone },
    });
    await pressMap(view.result.current.onPress);
    await view.rerender({ ...options, selectedFeature });
    await completeHit();

    expect(options.onFeaturePress).not.toHaveBeenCalled();
  },
);

test.each(["getZoom", "queryRenderedFeatures", "project"] as const)(
  "leaves selection unchanged when %s fails",
  reportsNativeQueryFailureWithoutReplacingSelection,
);

/** Preserve the selected feature and leave an operation-level diagnostic when the renderer fails. */
async function reportsNativeQueryFailureWithoutReplacingSelection(
  method: keyof FeatureQueryMap,
): Promise<void> {
  const { options, native } = prepareFeaturePressFixture();
  const warning = jest
    .spyOn(console, "warn")
    .mockImplementation(ignoreExpectedWarning);
  try {
    native.queryRenderedFeatures.mockResolvedValue([milestone.toGeoJSON()]);
    native[method].mockRejectedValue(Error("Native failure"));
    const view = await renderHook(useMapFeaturePress, {
      initialProps: options,
    });
    await pressMap(view.result.current.onPress);
    expect(options.onFeaturePress).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith(
      "Could not query the map for a tapped railway feature",
    );
  } finally {
    warning.mockRestore();
  }

  /** Keep the expected warning observable without writing it to the test console. */
  function ignoreExpectedWarning(): void {}
}

test("does not query an unready map", doesNotQueryUnreadyMap);

/** Does not query an unready map. */
async function doesNotQueryUnreadyMap(): Promise<void> {
  const { options, native } = prepareFeaturePressFixture();
  options.ready.current = false;
  const view = await renderHook(useMapFeaturePress, { initialProps: options });
  await pressMap(view.result.current.onPress);
  expect(native.getZoom).not.toHaveBeenCalled();
}
