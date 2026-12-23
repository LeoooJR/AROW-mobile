import type { ReactElement } from "react";
import type { MapProps } from "@/components/adapters/map/map-props";
import type { UseSimulationResult } from "@/features/use-simulation";
import { render, screen } from "@testing-library/react-native";

import { useRailwayReference } from "@/features/use-railway-reference";
import { useRealLocation } from "@/features/use-real-location";

import Index from "@/app/index";
jest.mock(
  "@/features/use-visible-milestones",
  /** Observe the route's initial point layer before any viewport lookup. */
  function mockVisibleMilestones(): Pick<
    typeof import("@/features/use-visible-milestones"),
    "useVisibleMilestones"
  > {
    return { useVisibleMilestones: jest.fn().mockReturnValue([]) };
  },
);
jest.mock(
  "@/components/adapters/toast",
  /** Allow lookup feedback calls while the route renders without a toast provider. */
  function mockToast(): Pick<
    typeof import("@/components/adapters/toast"),
    "useToast"
  > {
    return { useToast: idleToast };

    /** Keep this route independent of an overlay or notification container. */
    function idleToast(): ReturnType<
      (typeof import("@/components/adapters/toast"))["useToast"]
    > {
      return {
        show: jest.fn(),
        close: jest.fn(),
        closeAll: jest.fn(),
        isActive: jest.fn(),
      };
    }
  },
);
jest.mock(
  "expo-asset",
  /** Make the bundled railway geometry available without a filesystem access. */
  function mockBundledAssets(): {
    readonly useAssets: () => readonly [
      readonly { readonly localUri: string }[],
    ];
  } {
    return { useAssets: loadedRailways };

    /** Supply the exact local URI whose forwarding the route check observes. */
    function loadedRailways(): readonly [
      readonly { readonly localUri: string }[],
    ] {
      return [[{ localUri: "file:///railways.geojson" }]];
    }
  },
);
jest.mock("@/features/use-railway-reference");
jest.mock(
  "@/features/use-simulation",
  /** Keep simulation idle while checking the map's startup props. */
  function mockSimulation(): Pick<
    typeof import("@/features/use-simulation"),
    "useSimulation"
  > {
    return { useSimulation: idleSimulation };

    /** Use a complete idle model so route actions can safely refer to it. */
    function idleSimulation(): UseSimulationResult {
      return {
        start: jest.fn(),
        state: { status: "idle" },
        stop: jest.fn(),
        dismissStartError: jest.fn(),
        notificationWarningId: 0,
      };
    }
  },
);
jest.mock("@/features/use-real-location");
jest.mock(
  "@/components/adapters/map/map",
  /** Surface map props on a queryable view without invoking the native renderer. */
  function mockMap(): {
    readonly __esModule: true;
    readonly default: (props: MapProps) => ReactElement;
  } {
    const { View: MockView } =
      jest.requireActual<typeof import("react-native")>("react-native");
    return { __esModule: true, default: observeMapProps };

    /** Preserve each route-supplied prop so the test can assert what reaches Map. */
    function observeMapProps(props: MapProps): ReactElement {
      return <MockView {...props} testID="mock-map" />;
    }
  },
);
jest.mock(
  "@/components/composites/location-bar",
  /** Isolate map props from rendering stateful location controls. */
  function mockLocationBar(): {
    readonly __esModule: true;
    readonly default: () => null;
  } {
    return { __esModule: true, default: omitLocationBar };

    /** Keep the route mounted without creating unrelated location UI. */
    function omitLocationBar(): null {
      return null;
    }
  },
);
jest.mock(
  "@/components/composites/map-toolbar",
  /** Isolate the map from native sheets while checking the route's data props. */
  function mockMapToolbar(): {
    readonly __esModule: true;
    readonly default: () => null;
  } {
    return { __esModule: true, default: omitToolbar };

    /** Keep the route mounted without creating unrelated search UI. */
    function omitToolbar(): null {
      return null;
    }
  },
);

const useRailwayReferenceMock = jest.mocked(useRailwayReference);
const useRealLocationMock = jest.mocked(useRealLocation);

describe("Index", registerIndexTests);

/** Exercise the app route with feature providers installed through its regular entry point. */
function registerIndexTests(): void {
  beforeEach(prepareReferenceProviderFixture);

  /** Supply route-level railway reference capabilities without requiring the device database. */
  function prepareReferenceProviderFixture(): void {
    useRailwayReferenceMock.mockReturnValue({
      findVisibleMilestones: jest.fn().mockResolvedValue([]),
      findMilestoneNeighbours: jest.fn().mockResolvedValue(undefined),
      findRailwayMilestoneBounds: jest.fn().mockResolvedValue({}),
      milestoneSearch: {
        findMilestone: jest.fn(),
        loadRailways: jest.fn(),
        state: { status: "idle" },
      },
    });
    useRealLocationMock.mockReturnValue({
      openSettings: jest.fn(),
      requestAccess: jest.fn(),
      retry: jest.fn(),
      state: {
        position: {
          accuracy: 3,
          heading: 90,
          latitude: 45.74,
          longitude: 4.86,
        },
        status: "connected",
      },
    });
  }

  test(
    "passes railway geometry, viewport points and location data to the map",
    passesRailwayGeometryViewportPointsAndLocationDataToMap,
  );

  /** Passes railway geometry, viewport points and location data to the map. */
  async function passesRailwayGeometryViewportPointsAndLocationDataToMap(): Promise<void> {
    await render(<Index />);

    expect(screen.getByTestId("mock-map")).toHaveProp(
      "railwayData",
      "file:///railways.geojson",
    );
    expect(screen.getByTestId("mock-map")).toHaveProp("milestoneData", []);
    expect(screen.getByTestId("mock-map")).toHaveProp(
      "location",
      expect.objectContaining({ latitude: 45.74, longitude: 4.86 }),
    );
  }
}
