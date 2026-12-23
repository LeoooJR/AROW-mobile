import { waitForMockCalls } from "@/tests/wait-for-mock-calls";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from "@testing-library/react-native";
import { fetch } from "expo/fetch";
import * as ReactNative from "react-native";

import { Milestone } from "@arow/contract/domain/milestone";
import { useMapStartup } from "@/features/use-map-startup";
import {
  type AppStartupResult,
  useAppStartup,
} from "@/hooks/platform/use-app-startup";

import { DARK_MAP_STYLE } from "./style-dark";
import { LIGHT_MAP_STYLE } from "./style-light";
import Map from "./map";

jest.mock(
  "expo/fetch",
  /** Expose deterministic network outcomes while startup runs in Jest. */
  function mockFetchModule(): Pick<typeof import("expo/fetch"), "fetch"> {
    return { fetch: jest.fn() };
  },
);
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

const MILESTONE = new Milestone({
  id: new MilestoneId(new RailwaySectionId("001000", 1), 241_000),
  coordinates: { latitude: 45.74, longitude: 4.86 },
  label: "241+000",
});
const mockNativeMap = {
  getZoom: jest.fn().mockResolvedValue(15),
  project: jest.fn().mockResolvedValue([100, 100]),
  queryRenderedFeatures: jest.fn(),
};
jest.mock("@maplibre/maplibre-react-native", () => {
  const { useImperativeHandle } =
    jest.requireActual<typeof import("react")>("react");
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    Map: ({
      children,
      ref,
      ...props
    }: React.PropsWithChildren<Record<string, unknown>> & {
      ref?: React.Ref<typeof mockNativeMap>;
    }) => {
      useImperativeHandle(ref, () => mockNativeMap);
      return <MockView {...props}>{children}</MockView>;
    },
  };
});

jest.mock("./camera", () => {
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => (
      <MockView {...props} testID="mock-map-camera" />
    ),
  };
});

jest.mock("./user-location-marker", () => {
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => (
      <MockView {...props} testID="mock-user-location-marker" />
    ),
  };
});

jest.mock("./milestone-layer", () => {
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => (
      <MockView {...props} testID="mock-milestone-layer" />
    ),
  };
});

jest.mock("./railway-lines-source", () => {
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => (
      <MockView {...props} testID="mock-railway-lines-source" />
    ),
  };
});

describe("Map", registerMapTests);

/** Exercise renderer events through the adapter so its lifecycle matches the route contract. */
function registerMapTests(): void {
  test(
    "reports viewport bounds while an empty point array permits startup",
    reportsViewportBoundsWhileEmptyPointArrayPermitsStartup,
  );

  /** Reports viewport bounds while an empty point array permits startup. */
  async function reportsViewportBoundsWhileEmptyPointArrayPermitsStartup(): Promise<void> {
    const onViewportChange = jest.fn(),
      onReady = jest.fn();
    await render(
      <Map
        milestoneData={[]}
        railwayData="file:///railways.geojson"
        onViewportChange={onViewportChange}
        onReady={onReady}
      />,
    );
    await fireEvent(screen.getByTestId("arow-map"), "regionDidChange", {
      nativeEvent: { bearing: 0, bounds: [4, 45, 5, 46], zoom: 14 },
    });
    expect(onViewportChange).toHaveBeenCalledWith({
      bounds: [4, 45, 5, 46],
      zoom: 14,
    });
    await fireEvent(screen.getByTestId("arow-map"), "didFinishLoadingStyle");
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingFrameFully",
    );
    expect(onReady).toHaveBeenCalledTimes(1);
  }
  test(
    "a reported render still permits one subsequent loading failure",
    aReportedRenderStillPermitsOneSubsequentLoadingFailure,
  );

  /** A reported render still permits one subsequent loading failure. */
  async function aReportedRenderStillPermitsOneSubsequentLoadingFailure(): Promise<void> {
    const onReady = jest.fn();
    const onLoadError = jest.fn();
    await render(
      <Map
        onReady={onReady}
        onLoadError={onLoadError}
        railwayData="file:///railways.geojson"
        milestoneData={[MILESTONE]}
      />,
    );
    await fireEvent(screen.getByTestId("arow-map"), "didFinishLoadingStyle");
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingMapFully",
    );
    await fireEvent(screen.getByTestId("arow-map"), "didFailLoadingMap");
    await fireEvent(screen.getByTestId("arow-map"), "didFailLoadingMap");
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingFrameFully",
    );
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onLoadError).toHaveBeenCalledTimes(1);
  }

  test(
    "removing startup callbacks detaches render and loading-error listeners",
    removingStartupCallbacksDetachesRenderAndLoadingErrorListeners,
  );

  /** Removing startup callbacks detaches render and loading-error listeners. */
  async function removingStartupCallbacksDetachesRenderAndLoadingErrorListeners(): Promise<void> {
    const onReady = jest.fn();
    const onLoadError = jest.fn();
    const view = await render(
      <Map onReady={onReady} onLoadError={onLoadError} />,
    );
    await view.rerender(<Map />);
    expect(screen.getByTestId("arow-map")).not.toHaveProp(
      "onDidFinishRenderingMapFully",
    );
    expect(screen.getByTestId("arow-map")).not.toHaveProp(
      "onDidFinishRenderingFrameFully",
    );
    expect(screen.getByTestId("arow-map")).not.toHaveProp(
      "onDidFailLoadingMap",
    );
    expect(onReady).not.toHaveBeenCalled();
    expect(onLoadError).not.toHaveBeenCalled();
  }

  test(
    "accepts a fully rendered frame after loading style when no new map-cycle event arrives",
    acceptsFullyRenderedFrameAfterLoadingStyleWhenNoNewMapCycleEventArrives,
  );

  /** Accepts a fully rendered frame after loading style when no new map-cycle event arrives. */
  async function acceptsFullyRenderedFrameAfterLoadingStyleWhenNoNewMapCycleEventArrives(): Promise<void> {
    const onReady = jest.fn();
    await render(
      <Map
        onReady={onReady}
        railwayData="file:///railways.geojson"
        milestoneData={[MILESTONE]}
      />,
    );
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingFrameFully",
    );
    expect(onReady).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId("arow-map"), "didFinishLoadingStyle");
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingFrameFully",
    );
    expect(onReady).toHaveBeenCalledTimes(1);
  }
  test(
    "ignores partial rendering and missing sources before reporting readiness once",
    ignoresPartialRenderingAndMissingSourcesBeforeReportingReadinessOnce,
  );

  /** Ignores partial rendering and missing sources before reporting readiness once. */
  async function ignoresPartialRenderingAndMissingSourcesBeforeReportingReadinessOnce(): Promise<void> {
    const onReady = jest.fn();
    const view = await render(<Map onReady={onReady} />);
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingMapFully",
    );
    await fireEvent(screen.getByTestId("arow-map"), "didFinishLoadingStyle");
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingMapFully",
    );
    expect(onReady).not.toHaveBeenCalled();
    await view.rerender(
      <Map
        onReady={onReady}
        railwayData="file:///railways.geojson"
        milestoneData={[MILESTONE]}
      />,
    );
    await fireEvent(screen.getByTestId("arow-map"), "didFinishRenderingMap");
    expect(onReady).not.toHaveBeenCalled();
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingMapFully",
    );
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingMapFully",
    );
    expect(onReady).toHaveBeenCalledTimes(1);
  }

  test(
    "reports startup loading failure once and cannot report ready afterward",
    reportsStartupLoadingFailureOnceAndCannotReportReadyAfterward,
  );

  /** Reports startup loading failure once and cannot report ready afterward. */
  async function reportsStartupLoadingFailureOnceAndCannotReportReadyAfterward(): Promise<void> {
    const onReady = jest.fn();
    const onLoadError = jest.fn();
    await render(
      <Map
        onReady={onReady}
        onLoadError={onLoadError}
        railwayData="file:///railways.geojson"
        milestoneData={[MILESTONE]}
      />,
    );
    await fireEvent(screen.getByTestId("arow-map"), "didFailLoadingMap");
    await fireEvent(screen.getByTestId("arow-map"), "didFailLoadingMap");
    await fireEvent(screen.getByTestId("arow-map"), "didFinishLoadingStyle");
    await fireEvent(
      screen.getByTestId("arow-map"),
      "didFinishRenderingMapFully",
    );
    expect(onLoadError).toHaveBeenCalledTimes(1);
    expect(onReady).not.toHaveBeenCalled();
  }
  afterEach(restoreMapPlatformSpies);

  /** Prevent one theme or renderer setting from carrying over to the next map case. */
  function restoreMapPlatformSpies(): void {
    jest.restoreAllMocks();
  }

  test(
    "uses the light map style and keeps an empty milestone anchor",
    usesLightMapStyleAndKeepsEmptyMilestoneAnchor,
  );

  /** Uses the light map style and keeps an empty milestone anchor. */
  async function usesLightMapStyleAndKeepsEmptyMilestoneAnchor(): Promise<void> {
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue("light");

    await render(<Map recenterRequest={3} />);

    expect(screen.getByTestId("arow-map")).toHaveProp(
      "accessibilityLabel",
      "Carte ferroviaire interactive AROW",
    );
    expect(screen.getByTestId("arow-map")).toHaveProp(
      "mapStyle",
      LIGHT_MAP_STYLE,
    );
    expect(screen.getByTestId("mock-map-camera")).toHaveProp(
      "recenterRequest",
      3,
    );
    expect(screen.queryByTestId("mock-user-location-marker")).toBeNull();
    expect(screen.getByTestId("mock-milestone-layer")).not.toHaveProp("data");
    expect(screen.queryByTestId("mock-railway-lines-source")).toBeNull();
  }

  test(
    "uses the dark style and forwards location to camera and marker",
    usesDarkStyleAndForwardsLocationToCameraAndMarker,
  );

  /** Uses the dark style and forwards location to camera and marker. */
  async function usesDarkStyleAndForwardsLocationToCameraAndMarker(): Promise<void> {
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue("dark");
    const location = {
      heading: 90,
      latitude: 48.8566,
      longitude: 2.3522,
    };

    await render(<Map location={location} recenterRequest={2} />);

    expect(screen.getByTestId("arow-map")).toHaveProp(
      "mapStyle",
      DARK_MAP_STYLE,
    );
    expect(screen.getByTestId("mock-map-camera")).toHaveProp(
      "location",
      location,
    );
    expect(screen.getByTestId("mock-user-location-marker")).toHaveProp(
      "location",
      location,
    );
    expect(screen.getByTestId("mock-user-location-marker")).toHaveProp(
      "bearing",
      0,
    );
  }

  test(
    "updates marker rotation input after the map bearing changes",
    updatesMarkerRotationInputAfterMapBearingChanges,
  );

  /** Updates marker rotation input after the map bearing changes. */
  async function updatesMarkerRotationInputAfterMapBearingChanges(): Promise<void> {
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue("light");
    const location = { heading: null, latitude: 48, longitude: 2 };
    await render(<Map location={location} />);

    await fireEvent(screen.getByTestId("arow-map"), "regionDidChange", {
      nativeEvent: { bearing: 37 },
    });

    expect(screen.getByTestId("mock-user-location-marker")).toHaveProp(
      "bearing",
      37,
    );
  }

  test(
    "forwards viewport milestones to its presentation layer",
    forwardsViewportMilestonesToItsPresentationLayer,
  );

  /** Forwards viewport milestones to its presentation layer. */
  async function forwardsViewportMilestonesToItsPresentationLayer(): Promise<void> {
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue("light");

    await render(<Map milestoneData={[MILESTONE]} />);

    expect(screen.getByTestId("mock-milestone-layer")).toHaveProp("data", [
      MILESTONE,
    ]);
    expect(screen.getByTestId("mock-milestone-layer")).toHaveProp(
      "visible",
      true,
    );
  }

  test(
    "forwards searched milestone focus independently from location recentering",
    forwardsSearchedMilestoneFocusIndependentlyFromLocationRecentering,
  );

  /** Forwards searched milestone focus independently from location recentering. */
  async function forwardsSearchedMilestoneFocusIndependentlyFromLocationRecentering(): Promise<void> {
    await render(
      <Map focusLocation={MILESTONE.coordinates} focusRequest={4} />,
    );

    expect(screen.getByTestId("mock-map-camera")).toHaveProp(
      "focusLocation",
      MILESTONE.coordinates,
    );
    expect(screen.getByTestId("mock-map-camera")).toHaveProp("focusRequest", 4);
  }

  test(
    "forwards controlled railway and milestone visibility",
    forwardsControlledRailwayAndMilestoneVisibility,
  );

  /** Forwards controlled railway and milestone visibility. */
  async function forwardsControlledRailwayAndMilestoneVisibility(): Promise<void> {
    await render(
      <Map
        layerVisibility={{ milestone: false, railway: false }}
        milestoneData={[MILESTONE]}
        railwayData="file:///railways.geojson"
      />,
    );

    expect(screen.getByTestId("mock-milestone-layer")).toHaveProp(
      "visible",
      false,
    );
    expect(screen.getByTestId("mock-railway-lines-source")).toHaveProp(
      "visible",
      false,
    );
  }

  test(
    "owns presses centrally and derives linked milestone selection",
    ownsPressesCentrallyAndDerivesLinkedMilestoneSelection,
  );

  /** Owns presses centrally and derives linked milestone selection. */
  async function ownsPressesCentrallyAndDerivesLinkedMilestoneSelection(): Promise<void> {
    const onFeaturePress = jest.fn();

    await render(
      <Map
        milestoneData={[MILESTONE]}
        onFeaturePress={onFeaturePress}
        railwayData="file:///railways.geojson"
        selectedFeature={MILESTONE}
      />,
    );

    expect(screen.getByTestId("mock-railway-lines-source")).toHaveProp(
      "data",
      "file:///railways.geojson",
    );
    expect(screen.getByTestId("mock-railway-lines-source")).not.toHaveProp(
      "onFeaturePress",
    );
    expect(screen.getByTestId("mock-railway-lines-source")).toHaveProp(
      "selectedSection",
      MILESTONE.id.sectionId,
    );
    expect(screen.getByTestId("mock-milestone-layer")).not.toHaveProp(
      "onFeaturePress",
    );
    expect(screen.getByTestId("mock-milestone-layer")).toHaveProp(
      "selectedMilestone",
      MILESTONE,
    );
    mockNativeMap.getZoom.mockResolvedValue(15);
    mockNativeMap.project.mockResolvedValue([100, 100]);
    mockNativeMap.queryRenderedFeatures.mockResolvedValue([
      MILESTONE.toGeoJSON(),
    ]);
    await fireEvent(screen.getByTestId("arow-map"), "didFinishLoadingStyle");
    await fireEvent(screen.getByTestId("arow-map"), "press", {
      nativeEvent: { point: [100, 100], lngLat: [4.86, 45.74] },
    });
    await waitForMockCalls(onFeaturePress, 1);
    expect(onFeaturePress).toHaveBeenCalledWith(
      expect.objectContaining({ id: MILESTONE.id }),
    );
  }
}

function StartupMap({ startup }: { readonly startup: AppStartupResult }) {
  const onReady = useMapStartup(startup);
  return (
    <Map
      onReady={onReady}
      onLoadError={startup.status === "loading" ? startup.onFailure : undefined}
      railwayData="file:///railways.geojson"
      milestoneData={[MILESTONE]}
    />
  );
}

function StartupHarness() {
  const startup = useAppStartup("android");
  return (
    <ReactNative.View>
      <ReactNative.Text role="status">{startup.status}</ReactNative.Text>
      <StartupMap key={startup.attempt} startup={startup} />
      {startup.status === "error" ? (
        <ReactNative.Pressable role="button" onPress={startup.retry}>
          <ReactNative.Text>Réessayer</ReactNative.Text>
        </ReactNative.Pressable>
      ) : null}
    </ReactNative.View>
  );
}

type BasemapResponse = Awaited<ReturnType<typeof fetch>>;
const basemapResponse = () =>
  ({
    ok: true,
    json: async () => ({ tiles: ["https://tiles.test/{z}/{x}/{y}.pbf"] }),
  }) as BasemapResponse;

async function renderFullMap() {
  await fireEvent(screen.getByTestId("arow-map"), "didFinishLoadingStyle");
  await fireEvent(screen.getByTestId("arow-map"), "didFinishRenderingMapFully");
}

describe("Map startup integration", registerMapStartupIntegrationTests);

/** Check that the route reports readiness from the renderer and network availability together. */
function registerMapStartupIntegrationTests(): void {
  beforeEach(resetMapMetadataFetch);

  /** Supply independent basemap metadata for each map case. */
  function resetMapMetadataFetch(): void {
    jest.mocked(fetch).mockReset();
  }

  test(
    "render then failure stays in error after late metadata success, and retry can become ready",
    renderThenFailureStaysInErrorAfterLateMetadataSuccessAndRetryCanBecomeReady,
  );

  /** Render then failure stays in error after late metadata success, and retry can become ready. */
  async function renderThenFailureStaysInErrorAfterLateMetadataSuccessAndRetryCanBecomeReady(): Promise<void> {
    const { promise: basemapReply, resolve } =
      Promise.withResolvers<BasemapResponse>();
    jest
      .mocked(fetch)
      .mockReturnValueOnce(basemapReply)
      .mockResolvedValueOnce(basemapResponse());
    await render(<StartupHarness />);
    await renderFullMap();
    expect(screen.getByRole("status")).toHaveTextContent("loading");
    const signal = jest.mocked(fetch).mock.calls[0][1]?.signal;
    await fireEvent(screen.getByTestId("arow-map"), "didFailLoadingMap");
    expect(screen.getByRole("status")).toHaveTextContent("error");
    expect(signal?.aborted).toBe(true);
    await act(async () => resolve(basemapResponse()));
    expect(screen.getByRole("status")).toHaveTextContent("error");
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Réessayer" }));
    expect(screen.getByRole("status")).toHaveTextContent("loading");
    await renderFullMap();
    expect(screen.getByRole("status")).toHaveTextContent("ready");
    expect(fetch).toHaveBeenCalledTimes(2);
  }

  test(
    "successful startup ignores subsequent map-loading failures",
    successfulStartupIgnoresSubsequentMapLoadingFailures,
  );

  /** Successful startup ignores subsequent map-loading failures. */
  async function successfulStartupIgnoresSubsequentMapLoadingFailures(): Promise<void> {
    jest.mocked(fetch).mockResolvedValue(basemapResponse());
    await render(<StartupHarness />);
    await renderFullMap();
    expect(screen.getByRole("status")).toHaveTextContent("ready");
    await fireEvent(screen.getByTestId("arow-map"), "didFailLoadingMap");
    expect(screen.getByRole("status")).toHaveTextContent("ready");
    expect(screen.queryByRole("button", { name: "Réessayer" })).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  }
}
