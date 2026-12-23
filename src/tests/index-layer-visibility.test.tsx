import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { BackHandler } from "react-native";

import { Milestone } from "@arow/contract/domain/milestone";
import { Railway } from "@arow/contract/domain/railway";

import Index from "@/app/index";
jest.mock("@/features/use-visible-milestones", () => ({
  useVisibleMilestones: () => [],
}));
const mockFindBounds = jest.fn().mockResolvedValue({});
const mockFindNeighbours = jest.fn().mockResolvedValue(undefined);
const mockToast = { show: jest.fn(), close: jest.fn() };
jest.mock("@/components/adapters/toast", () => ({
  useToast: () => mockToast,
}));

const mockMilestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
  coordinates: { latitude: 45.74744, longitude: 4.85933 },
  label: "509+000",
});
const mockRailwayLine = new Railway({
  code: "893000",
  name: "Ligne test",
  sections: [
    {
      geometry: {
        gaiaId: "railway-gaia-id",
        railwayType: "Ligne",
        status: "present",
      },
      sectionRank: 1,
    },
  ],
});
const mockRailway = mockRailwayLine.sections[0];

jest.mock("expo-asset", () => ({
  useAssets: () => [[{ localUri: "file:///railways.geojson" }]],
}));

jest.mock("@/statics/lignes-par-type.geojson", () => "railway-asset");

jest.mock("@/features/use-simulation", () => ({
  useSimulation: () => ({
    start: jest.fn(),
    state: { status: "idle" },
    stop: jest.fn(),
  }),
}));

jest.mock("@/features/use-real-location", () => ({
  useRealLocation: () => ({
    openSettings: jest.fn(),
    requestAccess: jest.fn(),
    retry: jest.fn(),
    state: {
      position: { heading: null, latitude: 45.74491, longitude: 4.86234 },
      status: "connected",
    },
  }),
}));

jest.mock("@/features/use-railway-reference", () => ({
  useRailwayReference: () => ({
    findRailwayMilestoneBounds: mockFindBounds,
    findMilestoneNeighbours: mockFindNeighbours,
    milestoneSearch: {
      findMilestone: jest.fn(),
      loadRailways: jest.fn(),
      state: { status: "unavailable" },
    },
  }),
}));

jest.mock("@/components/adapters/map/map", () => {
  const {
    Pressable: MockPressable,
    Text: MockText,
    View: MockView,
  } = jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: ({
      focusLocation,
      focusRequest,
      layerVisibility,
      onFeaturePress,
    }: {
      readonly focusLocation?: { latitude: number; longitude: number };
      readonly focusRequest?: number;
      readonly layerVisibility: { milestone: boolean; railway: boolean };
      readonly onFeaturePress: (feature: { readonly kind: string }) => void;
    }) => (
      <MockView
        testID="mock-map"
        {...{ focusLocation, focusRequest }}
        {...layerVisibility}
      >
        <MockPressable
          onPress={() => {
            onFeaturePress(mockRailway);
          }}
          role="button"
        >
          <MockText>Select railway</MockText>
        </MockPressable>
        <MockPressable
          onPress={() => {
            onFeaturePress(mockMilestone);
          }}
          role="button"
        >
          <MockText>Select milestone</MockText>
        </MockPressable>
      </MockView>
    ),
  };
});

jest.mock("@/components/composites/map-toolbar", () => {
  const {
    Pressable: MockPressable,
    Text: MockText,
    View: MockView,
  } = jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: ({
      mapFocused,
      onMapFocusChange,
      onMilestoneSelect,
      onVisibilityChange,
    }: {
      readonly mapFocused: boolean;
      readonly onMapFocusChange: (
        change: import("@/features/use-map-selection").MapFocusChange,
      ) => void;
      readonly onMilestoneSelect: (milestone: Milestone) => void;
      readonly onVisibilityChange: (
        change: import("@/components/adapters/map/layer-visibility").MapLayerVisibilityChange,
      ) => void;
    }) => (
      <MockView testID="mock-map-toolbar">
        {!mapFocused ? (
          <>
            <MockPressable
              onPress={() => {
                onVisibilityChange({ layer: "railway", visible: false });
              }}
              role="button"
            >
              <MockText>Hide railway</MockText>
            </MockPressable>
            <MockPressable
              onPress={() => {
                onMilestoneSelect(mockMilestone);
              }}
              role="button"
            >
              <MockText>Use searched milestone</MockText>
            </MockPressable>
            <MockPressable
              onPress={() => {
                onVisibilityChange({ layer: "milestone", visible: false });
              }}
              role="button"
            >
              <MockText>Hide milestone</MockText>
            </MockPressable>
          </>
        ) : null}
        <MockPressable
          aria-label={
            mapFocused
              ? "Quitter le mode carte seule"
              : "Activer le mode carte seule"
          }
          aria-pressed={mapFocused}
          onPress={() => {
            onMapFocusChange({ focused: !mapFocused });
          }}
          role="button"
          testID="map-focus-button"
        />
      </MockView>
    ),
  };
});

jest.mock(
  "@/components/composites/map-feature-details-card/milestone-details-card",
  () => {
    const {
      Pressable: MockPressable,
      Text: MockText,
      View: MockView,
    } = jest.requireActual<typeof import("react-native")>("react-native");

    return {
      __esModule: true,
      default: ({
        feature,
        onClose,
        showSimulationAction,
      }: {
        readonly feature: { readonly kind: string };
        readonly onClose: () => void;
        readonly showSimulationAction?: boolean;
      }) => (
        <MockView>
          <MockText testID="mock-details">{feature.kind}</MockText>
          {showSimulationAction ? (
            <MockText>Raised for simulation action</MockText>
          ) : null}
          <MockPressable onPress={onClose} role="button">
            <MockText>Close details</MockText>
          </MockPressable>
        </MockView>
      ),
    };
  },
);

jest.mock(
  "@/components/composites/map-feature-details-card/railway-details-card",
  () =>
    jest.requireMock(
      "@/components/composites/map-feature-details-card/milestone-details-card",
    ),
);

jest.mock("@/components/composites/location-bar", () => {
  const { Text: MockText, View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: ({
      showSimulationAction,
    }: {
      readonly showSimulationAction?: boolean;
    }) => (
      <MockView testID="mock-location-bar">
        {showSimulationAction ? <MockText>Simulation action</MockText> : null}
      </MockView>
    ),
  };
});

describe("map screen layer visibility", registerMapScreenLayerVisibilityTests);

/** Use the route callbacks to verify selection and rendering remain consistent as layers change. */
function registerMapScreenLayerVisibilityTests(): void {
  test(
    "starts with both optional layers visible",
    startsWithBothOptionalLayersVisible,
  );

  /** Starts with both optional layers visible. */
  async function startsWithBothOptionalLayersVisible(): Promise<void> {
    await render(<Index />);

    expect(screen.getByTestId("mock-map")).toHaveProp("railway", true);
    expect(screen.getByTestId("mock-map")).toHaveProp("milestone", true);
  }

  test(
    "clears only a selection owned by the layer being hidden",
    clearsOnlySelectionOwnedByLayerBeingHidden,
  );

  /** Clears only a selection owned by the layer being hidden. */
  async function clearsOnlySelectionOwnedByLayerBeingHidden(): Promise<void> {
    const user = userEvent.setup();
    await render(<Index />);

    await user.press(screen.getByRole("button", { name: "Select railway" }));
    expect(screen.getByTestId("mock-details")).toHaveTextContent(
      "railway-section",
    );
    await user.press(screen.getByRole("button", { name: "Hide milestone" }));
    expect(screen.getByTestId("mock-details")).toHaveTextContent(
      "railway-section",
    );
    await user.press(screen.getByRole("button", { name: "Hide railway" }));
    expect(screen.queryByTestId("mock-details")).not.toBeOnTheScreen();
  }

  test(
    "clears an open milestone card when milestones are hidden",
    clearsOpenMilestoneCardWhenMilestonesAreHidden,
  );

  /** Clears an open milestone card when milestones are hidden. */
  async function clearsOpenMilestoneCardWhenMilestonesAreHidden(): Promise<void> {
    const user = userEvent.setup();
    await render(<Index />);

    await user.press(screen.getByRole("button", { name: "Select milestone" }));
    expect(screen.getByTestId("mock-details")).toHaveTextContent("milestone");
    await user.press(screen.getByRole("button", { name: "Hide milestone" }));

    expect(screen.queryByTestId("mock-details")).not.toBeOnTheScreen();
  }

  test(
    "restores, selects, and focuses a searched milestone",
    restoresSelectsAndFocusesSearchedMilestone,
  );

  /** Restores, selects, and focuses a searched milestone. */
  async function restoresSelectsAndFocusesSearchedMilestone(): Promise<void> {
    const user = userEvent.setup();
    await render(<Index />);

    await user.press(screen.getByRole("button", { name: "Hide milestone" }));
    expect(screen.getByTestId("mock-map")).toHaveProp("milestone", false);
    await user.press(
      screen.getByRole("button", { name: "Use searched milestone" }),
    );

    expect(screen.getByTestId("mock-map")).toHaveProp("milestone", true);
    expect(screen.getByTestId("mock-map")).toHaveProp(
      "focusLocation",
      mockMilestone.coordinates,
    );
    expect(screen.getByTestId("mock-map")).toHaveProp("focusRequest", 1);
    expect(screen.getByTestId("mock-details")).toHaveTextContent("milestone");
    expect(screen.getByText("Simulation action")).toBeOnTheScreen();
    expect(screen.getByText("Raised for simulation action")).toBeOnTheScreen();
  }

  test(
    "shows the simulation action only while a searched result is selected",
    showsSimulationActionOnlyWhileSearchedResultIsSelected,
  );

  /** Shows the simulation action only while a searched result is selected. */
  async function showsSimulationActionOnlyWhileSearchedResultIsSelected(): Promise<void> {
    const user = userEvent.setup();
    await render(<Index />);

    await user.press(screen.getByRole("button", { name: "Select milestone" }));
    expect(screen.queryByText("Simulation action")).not.toBeOnTheScreen();

    await user.press(
      screen.getByRole("button", { name: "Use searched milestone" }),
    );
    expect(screen.getByText("Simulation action")).toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "Select railway" }));
    expect(screen.queryByText("Simulation action")).not.toBeOnTheScreen();

    await user.press(
      screen.getByRole("button", { name: "Use searched milestone" }),
    );
    await user.press(screen.getByRole("button", { name: "Close details" }));
    expect(screen.queryByText("Simulation action")).not.toBeOnTheScreen();

    await user.press(
      screen.getByRole("button", { name: "Use searched milestone" }),
    );
    await user.press(screen.getByRole("button", { name: "Hide milestone" }));
    expect(screen.queryByText("Simulation action")).not.toBeOnTheScreen();
  }

  test(
    "hides overlays in map-only mode and restores searched selection state",
    hidesOverlaysInMapOnlyModeAndRestoresSearchedSelectionState,
  );

  /** Hides overlays in map-only mode and restores searched selection state. */
  async function hidesOverlaysInMapOnlyModeAndRestoresSearchedSelectionState(): Promise<void> {
    const user = userEvent.setup();
    await render(<Index />);

    await user.press(
      screen.getByRole("button", { name: "Use searched milestone" }),
    );
    await user.press(
      screen.getByRole("button", { name: "Activer le mode carte seule" }),
    );

    expect(screen.getByTestId("mock-map")).toBeOnTheScreen();
    expect(screen.getByTestId("mock-map-toolbar")).toBeOnTheScreen();
    expect(screen.queryByTestId("mock-details")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("mock-location-bar")).not.toBeOnTheScreen();
    expect(screen.queryByText("Simulation action")).not.toBeOnTheScreen();
    expect(screen.queryByText("Hide railway")).not.toBeOnTheScreen();
    expect(screen.queryByText("Use searched milestone")).not.toBeOnTheScreen();

    await user.press(
      screen.getByRole("button", { name: "Quitter le mode carte seule" }),
    );

    expect(screen.getByTestId("mock-details")).toHaveTextContent("milestone");
    expect(screen.getByTestId("mock-location-bar")).toBeOnTheScreen();
    expect(screen.getByText("Simulation action")).toBeOnTheScreen();
    expect(screen.getByText("Raised for simulation action")).toBeOnTheScreen();
  }

  test(
    "exits map-only mode when a map feature is selected",
    exitsMapOnlyModeWhenMapFeatureIsSelected,
  );

  /** Exits map-only mode when a map feature is selected. */
  async function exitsMapOnlyModeWhenMapFeatureIsSelected(): Promise<void> {
    const user = userEvent.setup();
    await render(<Index />);

    await user.press(
      screen.getByRole("button", { name: "Activer le mode carte seule" }),
    );
    await user.press(screen.getByRole("button", { name: "Select railway" }));

    expect(
      screen.getByRole("button", { name: "Activer le mode carte seule" }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("mock-details")).toHaveTextContent(
      "railway-section",
    );
    expect(screen.getByTestId("mock-location-bar")).toBeOnTheScreen();
    expect(screen.queryByText("Simulation action")).not.toBeOnTheScreen();
  }

  test(
    "consumes Android back only while map-only mode is active",
    consumesAndroidBackOnlyWhileMapOnlyModeIsActive,
  );

  /** Consumes Android back only while map-only mode is active. */
  async function consumesAndroidBackOnlyWhileMapOnlyModeIsActive(): Promise<void> {
    let backHandler:
      Parameters<typeof BackHandler.addEventListener>[1] | undefined;
    const remove = jest.fn();
    const addEventListener = jest
      .spyOn(BackHandler, "addEventListener")
      .mockImplementation((_eventName, handler) => {
        backHandler = handler;
        return { remove };
      });
    const user = userEvent.setup();
    await render(<Index />);

    expect(addEventListener).not.toHaveBeenCalled();
    await user.press(
      screen.getByRole("button", { name: "Activer le mode carte seule" }),
    );
    expect(addEventListener).toHaveBeenCalledWith(
      "hardwareBackPress",
      expect.any(Function),
    );

    await act(() => {
      expect(backHandler?.({ type: "hardwareBackPress", timeStamp: 0 })).toBe(
        true,
      );
    });

    expect(remove).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Activer le mode carte seule" }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("mock-location-bar")).toBeOnTheScreen();
    addEventListener.mockRestore();
  }
}
