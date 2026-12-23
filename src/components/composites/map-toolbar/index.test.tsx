import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from "@testing-library/react-native";
import { type ReactElement, useState } from "react";
import type { MapFocusChange } from "@/features/use-map-selection";

import {
  DEFAULT_MAP_LAYER_VISIBILITY,
  type MapLayerVisibility,
  type MapLayerVisibilityChange,
} from "@/components/adapters/map/layer-visibility";
import { Milestone } from "@arow/contract/domain/milestone";
import type {
  MilestoneSearchModel,
  RailwaySearchState,
} from "@/features/railway-reference/search/contracts";
import { Railway } from "@arow/contract/domain/railway";

import MapToolbar from "./index";

let mockSafeAreaTop = 0;
let mockWindowWidth = 412;
const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
  coordinates: { latitude: 45.74744, longitude: 4.85933 },
  label: "509+000",
});
const milestoneSearch = {
  railways: [
    new Railway({
      code: "893000",
      name: "Ligne de Collonges-Fontaines à Lyon-Guillotière",
      sections: [
        {
          geometry: { status: "absent" },
          milestoneRange: {
            maximumLabel: "509+000",
            maximumPositionMeters: 509_000,
            minimumLabel: "509+000",
            minimumPositionMeters: 509_000,
          },
          sectionRank: 1,
        },
      ],
    }),
  ],
  status: "ready",
} satisfies RailwaySearchState;

jest.mock("react-native", () => {
  const actual =
    jest.requireActual<typeof import("react-native")>("react-native");

  return new Proxy(actual, {
    get(target, property, receiver) {
      if (property === "useColorScheme") {
        return () => "light";
      }

      if (property === "useWindowDimensions") {
        return () => ({
          fontScale: 1,
          height: 800,
          scale: 1,
          width: mockWindowWidth,
        });
      }

      return Reflect.get(target, property, receiver);
    },
  });
});

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({
    bottom: 0,
    left: 0,
    right: 0,
    top: mockSafeAreaTop,
  }),
}));

jest.mock("@/components/adapters/native-bottom-sheet", () => {
  const { Pressable: MockPressable, View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: ({
      children,
      isOpen,
      onDismiss,
    }: React.PropsWithChildren<{
      readonly isOpen: boolean;
      readonly onDismiss: () => void;
    }>) =>
      isOpen ? (
        <MockView testID="mock-native-bottom-sheet">
          {children}
          <MockPressable
            onPress={onDismiss}
            testID="mock-native-sheet-dismiss"
          />
        </MockView>
      ) : null,
  };
});

/** Drive the toolbar through the same controlled focus and layer props as the map. */
function ControlledToolbar({
  canSelectSimulationTarget = true,
  findMilestone,
  initiallyFocused = false,
  loadRailways = jest.fn(),
  onMapFocusChange = jest.fn(),
  searchState = milestoneSearch,
  onMilestoneSelect = jest.fn(),
  onVisibilityChange = jest.fn(),
}: {
  readonly canSelectSimulationTarget?: boolean;
  readonly findMilestone?: MilestoneSearchModel["findMilestone"];
  readonly initiallyFocused?: boolean;
  readonly loadRailways?: jest.Mock;
  readonly onMapFocusChange?: jest.Mock;
  readonly onMilestoneSelect?: jest.Mock;
  readonly onVisibilityChange?: jest.Mock;
  readonly searchState?: RailwaySearchState;
}): ReactElement {
  const [mapFocused, setMapFocused] = useState(initiallyFocused);
  const [visibility, setVisibility] = useState<MapLayerVisibility>(
    DEFAULT_MAP_LAYER_VISIBILITY,
  );

  return (
    <MapToolbar
      canSelectSimulationTarget={canSelectSimulationTarget}
      mapFocused={mapFocused}
      milestoneSearch={{
        findMilestone: findMilestone ?? readFixtureMilestone,
        loadRailways,
        state: searchState,
      }}
      onMapFocusChange={focusMap}
      onMilestoneSelect={onMilestoneSelect}
      onVisibilityChange={changeVisibleLayer}
      visibility={visibility}
    />
  );

  /** Make the selected fixture available while keeping tests free to supply a deferred lookup. */
  async function readFixtureMilestone(): Promise<Milestone> {
    return milestone;
  }

  /** Record the requested focus change and feed its controlled value back to the toolbar. */
  function focusMap(change: MapFocusChange): void {
    onMapFocusChange(change);
    setMapFocused(change.focused);
  }

  /** Apply each requested layer update to the latest fixture visibility. */
  function changeVisibleLayer(change: MapLayerVisibilityChange): void {
    onVisibilityChange(change);
    setVisibility(updateLayer);

    /** Preserve each layer that was outside the current switch event. */
    function updateLayer(current: MapLayerVisibility): MapLayerVisibility {
      return { ...current, [change.layer]: change.visible };
    }
  }
}

describe("MapToolbar", registerMapToolbarTests);

/** Protect the toolbar's sheet, focus, and layer interactions through user-facing controls. */
function registerMapToolbarTests(): void {
  beforeEach(restoreDefaultToolbarMetrics);

  /** Start each toolbar case with the baseline viewport and safe-area inset. */
  function restoreDefaultToolbarMetrics(): void {
    mockSafeAreaTop = 0;
    mockWindowWidth = 412;
  }

  test("renders the three prototype actions", rendersThreePrototypeActions);

  /** Renders the three prototype actions. */
  async function rendersThreePrototypeActions(): Promise<void> {
    await render(<ControlledToolbar />);

    expect(
      screen.getByRole("button", { name: "Rechercher un point" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "Afficher les couches de la carte",
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Activer le mode carte seule" }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("open-point-search")).toBeOnTheScreen();
    expect(screen.getByTestId("map-layers-button")).toBeOnTheScreen();
    expect(screen.getByTestId("map-focus-button")).toBeOnTheScreen();
  }

  test(
    "starts catalog loading immediately before opening point search",
    startsCatalogLoadingImmediatelyBeforeOpeningPointSearch,
  );

  /** Starts catalog loading immediately before opening point search. */
  async function startsCatalogLoadingImmediatelyBeforeOpeningPointSearch(): Promise<void> {
    const user = userEvent.setup();
    const loadRailways = jest.fn();
    await render(<ControlledToolbar loadRailways={loadRailways} />);

    await user.press(screen.getByTestId("open-point-search"));

    expect(loadRailways).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("point-search-sheet")).toBeOnTheScreen();
  }

  test(
    "enters map-only mode, closes search, and restores retained form state",
    entersMapOnlyModeClosesSearchAndRestoresRetainedFormState,
  );

  /** Enters map-only mode, closes search, and restores retained form state. */
  async function entersMapOnlyModeClosesSearchAndRestoresRetainedFormState(): Promise<void> {
    const user = userEvent.setup();
    const onMapFocusChange = jest.fn();
    await render(<ControlledToolbar onMapFocusChange={onMapFocusChange} />);

    await user.press(screen.getByTestId("open-point-search"));
    await user.type(
      screen.getByLabelText("Nom de ligne ou code unique"),
      "893000",
    );
    expect(screen.getByTestId("point-search-sheet")).toBeOnTheScreen();
    await user.press(
      screen.getByRole("button", { name: "Activer le mode carte seule" }),
    );

    expect(onMapFocusChange).toHaveBeenCalledWith({ focused: true });
    expect(screen.getByTestId("map-toolbar")).toBeOnTheScreen();
    expect(screen.queryByRole("dialog")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("open-point-search")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("map-layers-button")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("focus-enter-icon")).not.toBeOnTheScreen();
    expect(screen.getByTestId("focus-exit-icon")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Quitter le mode carte seule" }),
    ).toHaveProp("aria-pressed", true);
    expect(screen.getByTestId("map-toolbar")).toHaveProp(
      "className",
      expect.stringContaining("right-4 w-14"),
    );

    await user.press(
      screen.getByRole("button", { name: "Quitter le mode carte seule" }),
    );

    expect(onMapFocusChange).toHaveBeenLastCalledWith({ focused: false });
    expect(screen.getByTestId("focus-enter-icon")).toBeOnTheScreen();
    expect(screen.queryByTestId("focus-exit-icon")).not.toBeOnTheScreen();
    expect(screen.getByTestId("open-point-search")).toBeOnTheScreen();
    expect(screen.getByTestId("map-layers-button")).toBeOnTheScreen();

    await user.press(screen.getByTestId("open-point-search"));
    expect(
      screen.getByLabelText("Nom de ligne ou code unique"),
    ).toHaveDisplayValue("893000");
  }

  test(
    "hides the layers sheet when map-only mode is controlled externally",
    hidesLayersSheetWhenMapOnlyModeIsControlledExternally,
  );

  /** Hides the layers sheet when map-only mode is controlled externally. */
  async function hidesLayersSheetWhenMapOnlyModeIsControlledExternally(): Promise<void> {
    const user = userEvent.setup();
    const { rerender } = await render(
      <MapToolbar
        canSelectSimulationTarget
        mapFocused={false}
        milestoneSearch={{
          findMilestone: async () => milestone,
          loadRailways: jest.fn(),
          state: milestoneSearch,
        }}
        onMapFocusChange={jest.fn()}
        onMilestoneSelect={jest.fn()}
        onVisibilityChange={jest.fn()}
        visibility={DEFAULT_MAP_LAYER_VISIBILITY}
      />,
    );
    await user.press(screen.getByTestId("map-layers-button"));
    expect(screen.getByTestId("map-layers-sheet")).toBeOnTheScreen();

    await rerender(
      <MapToolbar
        canSelectSimulationTarget
        mapFocused
        milestoneSearch={{
          findMilestone: async () => milestone,
          loadRailways: jest.fn(),
          state: milestoneSearch,
        }}
        onMapFocusChange={jest.fn()}
        onMilestoneSelect={jest.fn()}
        onVisibilityChange={jest.fn()}
        visibility={DEFAULT_MAP_LAYER_VISIBILITY}
      />,
    );

    expect(screen.queryByTestId("map-layers-sheet")).not.toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Quitter le mode carte seule" }),
    ).toBeOnTheScreen();
  }

  test(
    "centers the milestone separator in an input-height container",
    centersMilestoneSeparatorInInputHeightContainer,
  );

  /** Centers the milestone separator in an input-height container. */
  async function centersMilestoneSeparatorInInputHeightContainer(): Promise<void> {
    const user = userEvent.setup();
    await render(<ControlledToolbar />);

    await user.press(screen.getByTestId("open-point-search"));

    expect(
      screen.getByTestId("milestone-input-separator", {
        includeHiddenElements: true,
      }),
    ).toHaveStyle({
      alignItems: "center",
      height: 52,
      justifyContent: "center",
    });
  }

  test(
    "resolves and emits an exact production milestone",
    resolvesAndEmitsExactProductionMilestone,
  );

  /** Resolves and emits an exact production milestone. */
  async function resolvesAndEmitsExactProductionMilestone(): Promise<void> {
    const user = userEvent.setup();
    const onMilestoneSelect = jest.fn();
    const findMilestone = jest.fn().mockResolvedValue(milestone);
    await render(
      <ControlledToolbar
        findMilestone={findMilestone}
        onMilestoneSelect={onMilestoneSelect}
      />,
    );

    await user.press(screen.getByTestId("open-point-search"));
    const usePoint = screen.getByRole("button", { name: "Utiliser ce point" });
    expect(usePoint).toBeDisabled();
    expect(
      screen.getByText(
        "Recherchez une ligne pour afficher les correspondances.",
      ),
    ).toBeOnTheScreen();

    await user.type(
      screen.getByRole("searchbox", {
        name: "Nom de ligne ou code unique",
      }),
      "893000",
    );
    await user.press(screen.getByTestId("line-result-893000"));
    expect(screen.getByTestId("section-choice-1")).toHaveProp(
      "aria-pressed",
      true,
    );

    await user.type(screen.getByLabelText("Kilomètre"), "509");
    await user.type(screen.getByLabelText("Partie métrique"), "000");

    expect(
      await screen.findByTestId("resolved-point-summary"),
    ).toHaveTextContent(/509\+000/);
    expect(usePoint).toBeEnabled();
    await user.press(usePoint);

    expect(onMilestoneSelect).toHaveBeenCalledWith(milestone);
    expect(findMilestone).toHaveBeenCalledTimes(1);
    const requestedId = findMilestone.mock.calls[0]?.[0] as MilestoneId;
    expect(requestedId).toBeInstanceOf(MilestoneId);
    expect(requestedId.value).toBe("893000:1:509000");
    expect(screen.queryByTestId("point-search-sheet")).not.toBeOnTheScreen();
  }

  test(
    "lets users resolve a PK while target preparation is unavailable",
    letsUsersResolvePKWhileTargetPreparationIsUnavailable,
  );

  /** Lets users resolve a PK while target preparation is unavailable. */
  async function letsUsersResolvePKWhileTargetPreparationIsUnavailable(): Promise<void> {
    const user = userEvent.setup();
    const onMilestoneSelect = jest.fn();
    const { rerender } = await render(
      <ControlledToolbar
        canSelectSimulationTarget={false}
        onMilestoneSelect={onMilestoneSelect}
      />,
    );
    await user.press(
      screen.getByRole("button", { name: "Rechercher un point" }),
    );
    await user.type(
      screen.getByRole("searchbox", { name: "Nom de ligne ou code unique" }),
      "893000",
    );
    await user.press(screen.getByTestId("line-result-893000"));
    await user.type(screen.getByLabelText("Kilomètre"), "509");
    await user.type(screen.getByLabelText("Partie métrique"), "000");
    expect(
      await screen.findByTestId("resolved-point-summary"),
    ).toHaveTextContent(/509\+000/);
    await user.press(screen.getByRole("button", { name: "Utiliser ce point" }));
    expect(onMilestoneSelect).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Utiliser ce point" }),
    ).toBeDisabled();

    await rerender(<ControlledToolbar onMilestoneSelect={onMilestoneSelect} />);
    await user.press(screen.getByRole("button", { name: "Utiliser ce point" }));
    expect(onMilestoneSelect).toHaveBeenCalledWith(milestone);
  }

  test(
    "formats resolved coordinates with their actual hemispheres",
    formatsResolvedCoordinatesWithTheirActualHemispheres,
  );

  /** Formats resolved coordinates with their actual hemispheres. */
  async function formatsResolvedCoordinatesWithTheirActualHemispheres(): Promise<void> {
    const southernWesternMilestone = new Milestone({
      id: new MilestoneId(
        new RailwaySectionId(milestone.lineCode, milestone.sectionRank),
        milestone.positionMeters,
      ),
      coordinates: { latitude: -12.5, longitude: -3.25 },
      label: milestone.label,
    });
    const user = userEvent.setup();
    await render(
      <ControlledToolbar
        findMilestone={async () => southernWesternMilestone}
      />,
    );

    await user.press(screen.getByTestId("open-point-search"));
    await user.type(
      screen.getByRole("searchbox", {
        name: "Nom de ligne ou code unique",
      }),
      "893000",
    );
    await user.press(screen.getByTestId("line-result-893000"));
    await user.type(screen.getByLabelText("Kilomètre"), "509");
    await user.type(screen.getByLabelText("Partie métrique"), "000");

    expect(await screen.findByText("12.50000 S · 3.25000 W")).toBeOnTheScreen();
  }

  test(
    "announces and disables submission during exact lookup",
    announcesAndDisablesSubmissionDuringExactLookup,
  );

  /** Announces and disables submission during exact lookup. */
  async function announcesAndDisablesSubmissionDuringExactLookup(): Promise<void> {
    const lookup = Promise.withResolvers<Milestone | undefined>();
    const user = userEvent.setup();
    await render(<ControlledToolbar findMilestone={() => lookup.promise} />);

    await user.press(screen.getByTestId("open-point-search"));
    await user.type(
      screen.getByLabelText("Nom de ligne ou code unique"),
      "893000",
    );
    await user.press(screen.getByTestId("line-result-893000"));
    await user.type(screen.getByLabelText("Kilomètre"), "509");
    await user.type(screen.getByLabelText("Partie métrique"), "000");

    expect(screen.getByRole("status")).toHaveTextContent(
      "Recherche du repère…",
    );
    expect(screen.getByTestId("search-step-milestone")).toBeBusy();
    expect(
      screen.getByRole("button", { name: "Utiliser ce point" }),
    ).toBeDisabled();

    lookup.resolve(milestone);
    expect(
      await screen.findByTestId("resolved-point-summary"),
    ).toBeOnTheScreen();
  }

  test("reports an exact lookup failure", reportsExactLookupFailure);

  /** Reports an exact lookup failure. */
  async function reportsExactLookupFailure(): Promise<void> {
    const user = userEvent.setup();
    await render(
      <ControlledToolbar
        findMilestone={jest.fn().mockRejectedValue(new Error("unavailable"))}
      />,
    );

    await user.press(screen.getByTestId("open-point-search"));
    await user.type(
      screen.getByLabelText("Nom de ligne ou code unique"),
      "893000",
    );
    await user.press(screen.getByTestId("line-result-893000"));
    await user.type(screen.getByLabelText("Kilomètre"), "509");
    await user.type(screen.getByLabelText("Partie métrique"), "000");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "La recherche de ce repère est momentanément indisponible.",
    );
  }

  test(
    "keeps search state when the native sheet is dismissed",
    keepsSearchStateWhenNativeSheetIsDismissed,
  );

  /** Keeps search state when the native sheet is dismissed. */
  async function keepsSearchStateWhenNativeSheetIsDismissed(): Promise<void> {
    const user = userEvent.setup();
    await render(<ControlledToolbar />);
    await user.press(screen.getByTestId("open-point-search"));
    expect(
      screen.queryByRole("button", { name: "Fermer la recherche" }),
    ).not.toBeOnTheScreen();
    await user.type(
      screen.getByLabelText("Nom de ligne ou code unique"),
      "893000",
    );
    await fireEvent.press(
      screen.getByTestId("mock-native-sheet-dismiss", {
        includeHiddenElements: true,
      }),
    );
    await user.press(screen.getByTestId("open-point-search"));

    expect(
      screen.getByLabelText("Nom de ligne ou code unique"),
    ).toHaveDisplayValue("893000");
  }

  test(
    "parses a complete pasted production milestone",
    parsesCompletePastedProductionMilestone,
  );

  /** Parses a complete pasted production milestone. */
  async function parsesCompletePastedProductionMilestone(): Promise<void> {
    const user = userEvent.setup();
    await render(<ControlledToolbar />);
    await user.press(screen.getByTestId("open-point-search"));
    await user.type(
      screen.getByLabelText("Nom de ligne ou code unique"),
      "893000",
    );
    await user.press(screen.getByTestId("line-result-893000"));
    await user.paste(screen.getByLabelText("Kilomètre"), "PK 509+000");

    expect(screen.getByLabelText("Kilomètre")).toHaveDisplayValue("509");
    expect(screen.getByLabelText("Partie métrique")).toHaveDisplayValue("000");
    expect(
      await screen.findByTestId("resolved-point-summary"),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Utiliser ce point" }),
    ).toBeEnabled();
  }

  test(
    "keeps point search and layers sheets mutually exclusive",
    keepsPointSearchAndLayersSheetsMutuallyExclusive,
  );

  /** Keeps point search and layers sheets mutually exclusive. */
  async function keepsPointSearchAndLayersSheetsMutuallyExclusive(): Promise<void> {
    const user = userEvent.setup();
    await render(<ControlledToolbar />);
    await user.press(screen.getByTestId("open-point-search"));
    await user.press(screen.getByTestId("map-layers-button"));

    expect(screen.queryByTestId("point-search-sheet")).not.toBeOnTheScreen();
    expect(screen.getByTestId("map-layers-sheet")).toBeOnTheScreen();
  }

  test.each([
    ["loading", "Chargement du référentiel ferroviaire…"],
    ["error", "Référentiel ferroviaire indisponible."],
  ] as const)("announces the %s search state", announcesRailwaySearchState);

  /** Catalogue loading and failure must be distinguishable to assistive technology. */ async function announcesRailwaySearchState(
    status: "error" | "loading",
    message:
      | "Chargement du référentiel ferroviaire…"
      | "Référentiel ferroviaire indisponible.",
  ): Promise<void> {
    const user = userEvent.setup();
    await render(<ControlledToolbar searchState={{ status }} />);
    await user.press(screen.getByTestId("open-point-search"));

    expect(screen.getByText(message)).toBeOnTheScreen();
  }

  test(
    "opens and dismisses the two-option railway layer sheet",
    opensAndDismissesTwoOptionRailwayLayerSheet,
  );

  /** Opens and dismisses the two-option railway layer sheet. */
  async function opensAndDismissesTwoOptionRailwayLayerSheet(): Promise<void> {
    const user = userEvent.setup();
    await render(<ControlledToolbar />);
    const layersButton = screen.getByRole("button", {
      name: "Afficher les couches de la carte",
    });

    expect(layersButton).toBeCollapsed();
    await user.press(layersButton);

    expect(layersButton).toBeExpanded();
    expect(screen.getByTestId("map-layers-sheet")).toHaveProp("role", "dialog");
    expect(screen.getByTestId("map-layers-sheet")).toHaveAccessibleName(
      "Couches ferroviaires",
    );
    expect(screen.getByText("Voies ferrées")).toBeOnTheScreen();
    expect(screen.getByText("Points kilométriques")).toBeOnTheScreen();
    expect(screen.queryByText("Gares et haltes")).not.toBeOnTheScreen();
    expect(screen.getByTestId("map-layers-sheet")).toHaveStyle({
      paddingBottom: 20,
    });

    expect(
      screen.queryByRole("button", { name: "Fermer les couches" }),
    ).not.toBeOnTheScreen();
    await fireEvent.press(
      screen.getByTestId("mock-native-sheet-dismiss", {
        includeHiddenElements: true,
      }),
    );

    expect(screen.queryByTestId("map-layers-sheet")).not.toBeOnTheScreen();
    expect(layersButton).toBeCollapsed();

    await user.press(
      screen.getByRole("button", {
        name: "Afficher les couches de la carte",
      }),
    );
    await fireEvent.press(
      screen.getByTestId("mock-native-sheet-dismiss", {
        includeHiddenElements: true,
      }),
    );

    expect(screen.queryByTestId("map-layers-sheet")).not.toBeOnTheScreen();
    expect(layersButton).toBeCollapsed();
  }

  test(
    "reports controlled visibility changes with accessible switch state",
    reportsControlledVisibilityChangesWithAccessibleSwitchState,
  );

  /** Reports controlled visibility changes with accessible switch state. */
  async function reportsControlledVisibilityChangesWithAccessibleSwitchState(): Promise<void> {
    const user = userEvent.setup();
    const onVisibilityChange = jest.fn();
    await render(<ControlledToolbar onVisibilityChange={onVisibilityChange} />);
    await user.press(screen.getByTestId("map-layers-button"));

    const railwaySwitch = screen.getByRole("switch", {
      name: "Masquer les voies ferrées",
    });
    const milestoneSwitch = screen.getByRole("switch", {
      name: "Masquer les points kilométriques",
    });
    expect(railwaySwitch).toBeChecked();
    expect(milestoneSwitch).toBeChecked();
    expect(screen.getByTestId("railways-layer-switch")).toBeOnTheScreen();
    expect(screen.getByTestId("milestones-layer-switch")).toBeOnTheScreen();

    await user.press(railwaySwitch);
    await user.press(milestoneSwitch);

    expect(onVisibilityChange).toHaveBeenNthCalledWith(1, {
      layer: "railway",
      visible: false,
    });
    expect(onVisibilityChange).toHaveBeenNthCalledWith(2, {
      layer: "milestone",
      visible: false,
    });
    expect(
      screen.getByRole("switch", { name: "Afficher les voies ferrées" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("switch", {
        name: "Afficher les points kilométriques",
      }),
    ).not.toBeChecked();
  }

  test(
    "uses the larger of the prototype offset and the top safe area",
    usesLargerOfPrototypeOffsetAndTopSafeArea,
  );

  /** Uses the larger of the prototype offset and the top safe area. */
  async function usesLargerOfPrototypeOffsetAndTopSafeArea(): Promise<void> {
    mockSafeAreaTop = 24;

    await render(<ControlledToolbar />);

    expect(screen.getByTestId("map-toolbar")).toHaveStyle({ top: 24 });
  }

  test(
    "adapts the prototype spacing on narrow screens",
    adaptsPrototypeSpacingOnNarrowScreens,
  );

  /** Adapts the prototype spacing on narrow screens. */
  async function adaptsPrototypeSpacingOnNarrowScreens(): Promise<void> {
    mockWindowWidth = 380;

    await render(<ControlledToolbar />);

    expect(screen.getByTestId("map-toolbar")).toHaveProp(
      "className",
      expect.stringContaining("inset-x-3 gap-2"),
    );
    expect(screen.getByText("Rechercher un point")).toHaveProp(
      "className",
      expect.stringContaining("text-sm"),
    );
  }
}
