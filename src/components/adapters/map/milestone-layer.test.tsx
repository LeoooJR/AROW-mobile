import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { render, screen } from "@testing-library/react-native";
import * as ReactNative from "react-native";
import {
  featureFilter,
  type FilterSpecification,
} from "@maplibre/maplibre-gl-style-spec";

import { Milestone } from "@arow/contract/domain/milestone";

import { MAP_LAYER_IDS } from "./layer-ids";
import MilestoneLayer from "./milestone-layer";

jest.mock("@maplibre/maplibre-react-native", () => {
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    GeoJSONSource: ({
      children,
      ...props
    }: React.PropsWithChildren<Record<string, unknown>>) => (
      <MockView {...props} testID="mock-milestone-source">
        {children}
      </MockView>
    ),
    Layer: ({ id, ...props }: Record<string, unknown>) => (
      <MockView {...props} testID={`mock-${id}`} />
    ),
  };
});

const MILESTONE = new Milestone({
  id: new MilestoneId(new RailwaySectionId("001000", 1), 241_000),
  coordinates: { latitude: 45.74, longitude: 4.86 },
  label: "241+000",
});

const FEATURE = {
  geometry: { coordinates: [4.86, 45.74], type: "Point" },
  id: "001000:1:241000",
  properties: {
    label: "241+000",
    lineCode: "001000",
    positionMeters: 241_000,
    sectionRank: 1,
  },
  type: "Feature",
} as const;

describe("MilestoneLayer", registerMilestoneLayerTests);

/** Verify the renderer keeps a stable source while selecting the displayed milestone bands. */
function registerMilestoneLayerTests(): void {
  afterEach(restoreMilestoneLayerSpies);

  /** Make each milestone case independent of renderer mocks used by prior cases. */
  function restoreMilestoneLayerSpies(): void {
    jest.restoreAllMocks();
  }

  test(
    "renders viewport points with the native zoom bands",
    rendersViewportPointsWithNativeZoomBands,
  );

  /** Renders viewport points with the native zoom bands. */
  async function rendersViewportPointsWithNativeZoomBands(): Promise<void> {
    await render(<MilestoneLayer data={[MILESTONE]} />);

    expect(screen.getByTestId("mock-milestone-source")).toHaveProp("data", {
      type: "FeatureCollection",
      features: [FEATURE],
    });
    expect(
      screen.getByTestId(`mock-${MAP_LAYER_IDS.milestone.dots}`),
    ).toHaveProp("minzoom", 10);
    expect(
      screen.getByTestId(`mock-${MAP_LAYER_IDS.milestone.labels}`),
    ).toHaveProp("minzoom", 13);
  }

  test(
    "renders viewport points with exact identities and coordinates without duplicating a selected point",
    rendersViewportPointsWithExactIdentitiesAndCoordinatesWithoutDuplicatingSelectedPoint,
  );

  /** Renders viewport points with exact identities and coordinates without duplicating a selected point. */
  async function rendersViewportPointsWithExactIdentitiesAndCoordinatesWithoutDuplicatingSelectedPoint(): Promise<void> {
    const view = await render(
      <MilestoneLayer data={[]} selectedMilestone={MILESTONE} />,
    );
    expect(screen.getByTestId("mock-milestone-source")).toHaveProp("data", {
      type: "FeatureCollection",
      features: [FEATURE],
    });
    await view.rerender(
      <MilestoneLayer data={[MILESTONE]} selectedMilestone={MILESTONE} />,
    );
    expect(screen.getByTestId("mock-milestone-source")).toHaveProp("data", {
      type: "FeatureCollection",
      features: [FEATURE],
    });
  }

  test(
    "keeps the same source mounted as viewport points arrive and clear",
    keepsSameSourceMountedAsViewportPointsArriveAndClear,
  );

  /** Keeps the same source mounted as viewport points arrive and clear. */
  async function keepsSameSourceMountedAsViewportPointsArriveAndClear(): Promise<void> {
    const view = await render(<MilestoneLayer />);
    const source = screen.getByTestId("mock-milestone-source");

    expect(screen.getByTestId("mock-milestone-source")).toHaveProp("data", {
      features: [],
      type: "FeatureCollection",
    });

    await view.rerender(<MilestoneLayer data={[MILESTONE]} />);
    expect(screen.getByTestId("mock-milestone-source")).toBe(source);
    expect(source).toHaveProp("data", {
      type: "FeatureCollection",
      features: [FEATURE],
    });

    await view.rerender(<MilestoneLayer data={[]} />);
    expect(screen.getByTestId("mock-milestone-source")).toBe(source);
    expect(source).toHaveProp("data", {
      type: "FeatureCollection",
      features: [],
    });
  }

  test("leaves feature presses to the map", leavesFeaturePressesToMap);

  /** Leaves feature presses to the map. */
  async function leavesFeaturePressesToMap(): Promise<void> {
    await render(<MilestoneLayer data={[MILESTONE]} />);
    expect(screen.getByTestId("mock-milestone-source")).not.toHaveProp(
      "onPress",
    );
  }

  test("highlights the selected milestone", highlightsSelectedMilestone);

  /** Highlights the selected milestone. */
  async function highlightsSelectedMilestone(): Promise<void> {
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue("light");
    await render(<MilestoneLayer selectedMilestone={MILESTONE} />);

    expect(
      screen.getByTestId(`mock-${MAP_LAYER_IDS.milestone.selected}`),
    ).toHaveProp("filter", ["==", ["id"], "001000:1:241000"]);
  }

  test(
    "keeps the ordering anchor mounted while layers are hidden",
    keepsOrderingAnchorMountedWhileLayersAreHidden,
  );

  /** Keeps the ordering anchor mounted while layers are hidden. */
  async function keepsOrderingAnchorMountedWhileLayersAreHidden(): Promise<void> {
    await render(
      <MilestoneLayer selectedMilestone={MILESTONE} visible={false} />,
    );

    expect(screen.getByTestId("mock-milestone-source")).not.toHaveProp(
      "onPress",
    );
    for (const layerId of [
      MAP_LAYER_IDS.milestone.dots,
      MAP_LAYER_IDS.milestone.selected,
      MAP_LAYER_IDS.milestone.labels,
    ]) {
      expect(screen.getByTestId(`mock-${layerId}`)).toHaveProp(
        "layout",
        expect.objectContaining({ visibility: "none" }),
      );
    }
  }

  test.each([
    [9.999, []],
    [10, [0, 1000]],
    [11.999, [0, 1000]],
    [12, [0, 500, 1000]],
    [13.999, [0, 500, 1000]],
    [14, [0, 100, 500, 1000]],
    [14.999, [0, 100, 500, 1000]],
    [15, [0, 1, 100, 500, 772, 1000]],
  ])(
    "filters already-loaded dots at zoom %s",
    /** Verify interval filtering against the MapLibre expressions the layer actually renders. */
    async function filtersMilestonesByVisibleZoomBand(
      zoom: number,
      expected: readonly number[],
    ): Promise<void> {
      await render(<MilestoneLayer />);
      const layers = screen.getAllByTestId(/^mock-railway-milestone-dots/);
      const displayed = [0, 1, 100, 500, 772, 1000].filter((position) =>
        layers.some(
          (layer) =>
            zoom >= layer.props.minzoom &&
            zoom < (layer.props.maxzoom ?? Infinity) &&
            featureFilter(layer.props.filter as FilterSpecification).filter(
              { zoom },
              { type: "Point", properties: { positionMeters: position } },
            ),
        ),
      );
      expect(displayed).toEqual(expected);
      expect(
        layers.filter(
          (layer) =>
            zoom >= layer.props.minzoom &&
            zoom < (layer.props.maxzoom ?? Infinity),
        ),
      ).toHaveLength(zoom < 10 ? 0 : 1);
    },
  );

  test(
    "retains only the selected irregular point and removes its label exception on close",
    retainsOnlySelectedIrregularPointAndRemovesItsLabelExceptionOnClose,
  );

  /** Retains only the selected irregular point and removes its label exception on close. */
  async function retainsOnlySelectedIrregularPointAndRemovesItsLabelExceptionOnClose(): Promise<void> {
    const irregular = new Milestone({
      id: new MilestoneId(MILESTONE.id.sectionId, 136_772),
      label: "136+772",
      coordinates: MILESTONE.coordinates,
    });
    const view = await render(
      <MilestoneLayer data={[]} selectedMilestone={irregular} />,
    );
    const label = () =>
      screen.getByTestId(`mock-${MAP_LAYER_IDS.milestone.labels}`);
    const selectedFilter = featureFilter(
      label().props.filter as FilterSpecification,
    );
    expect(
      selectedFilter.filter(
        { zoom: 13 },
        {
          id: irregular.id.value,
          type: "Point",
          properties: { positionMeters: 136_772 },
        },
      ),
    ).toBe(true);
    expect(
      selectedFilter.filter(
        { zoom: 13 },
        { id: "other", type: "Point", properties: { positionMeters: 136_772 } },
      ),
    ).toBe(false);
    expect(
      screen.getByTestId(`mock-${MAP_LAYER_IDS.milestone.selected}`),
    ).toHaveProp("minzoom", 10);
    await view.rerender(<MilestoneLayer data={[]} />);
    expect(
      screen.queryByTestId(`mock-${MAP_LAYER_IDS.milestone.selected}`),
    ).not.toBeOnTheScreen();
    expect(screen.getByTestId("mock-milestone-source")).toHaveProp("data", {
      type: "FeatureCollection",
      features: [],
    });
    expect(
      featureFilter(label().props.filter as FilterSpecification).filter(
        { zoom: 13 },
        {
          id: irregular.id.value,
          type: "Point",
          properties: { positionMeters: 136_772 },
        },
      ),
    ).toBe(false);
  }
}
