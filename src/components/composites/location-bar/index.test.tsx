import { fireEvent, render, screen } from "@testing-library/react-native";

import type {
  MockedLocationState,
  RealLocationState,
} from "@/features/real-location/real-location-state";

import LocationBar from "./index";
import { simulationActionPalette } from "./simulation-action-theme";

let mockSafeAreaBottom = 0;
let mockColorScheme: "dark" | "light" | null = "light";
let mockWindowWidth = 412;

jest.mock("react-native", () => {
  const actual =
    jest.requireActual<typeof import("react-native")>("react-native");

  return new Proxy(actual, {
    get(target, property, receiver) {
      if (property === "useColorScheme") {
        return () => mockColorScheme;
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
    bottom: mockSafeAreaBottom,
    left: 0,
    right: 0,
    top: 0,
  }),
}));

interface StateExpectation {
  readonly detail: string;
  readonly label: string;
  readonly state: RealLocationState | MockedLocationState;
}

test.each([{ mayBeActive: false }, { mayBeActive: true }])(
  "mock-app revocation pairs guidance with the safe action (ownership $mayBeActive)",

  /** Users must retain the recovery action that matches whether providers are still owned. */
  async function guidesRecoveryForRuntimeOwnership({
    mayBeActive,
  }: {
    readonly mayBeActive: boolean;
  }): Promise<void> {
    const press = jest.fn();
    await render(
      <LocationBar
        state={{
          status: "mocked",
          position: {
            accuracy: 3,
            heading: null,
            latitude: 45.74744,
            longitude: 4.85933,
          },
        }}
        simulation={{
          status: "error",
          origin: "reconciliation",
          code: "MOCK_PROVIDER_NOT_SELECTED",
          mayBeActive,
        }}
        showSimulationAction
        onSimulationPress={press}
      />,
    );
    const detail = mayBeActive
      ? "Sélectionnez AROW comme application de position fictive dans les options développeur, puis réessayez l’arrêt."
      : "Options développeur : sélectionnez AROW comme application de position fictive.";
    expect(screen.getByText(detail)).toBeOnTheScreen();
    expect(screen.queryByText("Active")).not.toBeOnTheScreen();
    const action = screen.getByRole("button", {
      name: mayBeActive ? "Réessayer l’arrêt" : "Réessayer la simulation",
    });
    await fireEvent.press(action);
    expect(press).toHaveBeenCalledTimes(1);
  },
);

const stateExpectations: readonly StateExpectation[] = [
  {
    detail: "Accès à la position…",
    label: "Position réelle, vérification en cours",
    state: { status: "checking" },
  },
  {
    detail: "Touchez pour activer la position",
    label:
      "Position réelle, autorisation requise. Touchez pour activer la position.",
    state: { status: "permissionRequired" },
  },
  {
    detail: "Validation de l’accès…",
    label: "Position réelle, autorisation en cours",
    state: { status: "requesting" },
  },
  {
    detail: "Recherche de la position…",
    label: "Position réelle, recherche en cours",
    state: { status: "locating" },
  },
  {
    detail: "Touchez pour réessayer",
    label:
      "Position réelle, services de localisation désactivés. Touchez pour réessayer.",
    state: { status: "servicesDisabled" },
  },
  {
    detail: "Touchez pour autoriser",
    label: "Position réelle, accès refusé. Touchez pour autoriser.",
    state: { canAskAgain: true, status: "denied" },
  },
  {
    detail: "Touchez pour ouvrir les réglages",
    label: "Position réelle, accès bloqué. Touchez pour ouvrir les réglages.",
    state: { canAskAgain: false, status: "denied" },
  },
  {
    detail: "Touchez pour réessayer",
    label: "Position réelle indisponible. Touchez pour réessayer.",
    state: { status: "error" },
  },
];

describe("LocationBar", registerLocationBarTests);

/** Protect the location and simulation controls' accessibility and presentation across states. */
function registerLocationBarTests(): void {
  beforeEach(restoreDefaultLocationBarMetrics);

  /** Start each layout case with the same theme, viewport width, and bottom inset. */
  function restoreDefaultLocationBarMetrics(): void {
    mockColorScheme = "light";
    mockSafeAreaBottom = 0;
    mockWindowWidth = 412;
  }

  test.each(stateExpectations)(
    "renders the $state.status presentation",

    /** Keep the label and supporting detail aligned with foreground location state. */
    async function matchesLocationStatePresentation({
      detail,
      label,
      state,
    }: StateExpectation): Promise<void> {
      await render(<LocationBar state={state} />);

      expect(screen.getByLabelText(label)).toBeOnTheScreen();
      expect(screen.getByText(detail)).toBeOnTheScreen();
      expect(screen.getByTestId("location-status")).toBeOnTheScreen();
      expect(screen.queryByTestId("center-location")).toBeNull();
    },
  );

  test(
    "formats a connected real position and rounds its accuracy",
    formatsConnectedRealPositionAndRoundsItsAccuracy,
  );

  /** Formats a connected real position and rounds its accuracy. */
  async function formatsConnectedRealPositionAndRoundsItsAccuracy(): Promise<void> {
    await render(
      <LocationBar
        state={{
          position: {
            accuracy: 4.6,
            heading: null,
            latitude: -48.8566,
            longitude: -2.3522,
          },
          status: "connected",
        }}
      />,
    );

    expect(screen.getByText("Position réelle")).toBeOnTheScreen();
    expect(screen.getByText("Connectée")).toBeOnTheScreen();
    expect(
      screen.getByText("48.85660 S · 2.35220 O · précision 5 m"),
    ).toBeOnTheScreen();
  }

  test(
    "formats mocked coordinates and unavailable accuracy",
    formatsMockedCoordinatesAndUnavailableAccuracy,
  );

  /** Formats mocked coordinates and unavailable accuracy. */
  async function formatsMockedCoordinatesAndUnavailableAccuracy(): Promise<void> {
    await render(
      <LocationBar
        state={{
          position: {
            accuracy: null,
            heading: 0,
            latitude: 0,
            longitude: 1.25,
          },
          status: "mocked",
        }}
      />,
    );

    expect(screen.getByText("Position simulée")).toBeOnTheScreen();
    expect(screen.getByText("Active")).toBeOnTheScreen();
    expect(
      screen.getByText("0.00000 N · 1.25000 E · précision indisponible"),
    ).toBeOnTheScreen();
  }

  test(
    "clamps a negative reported accuracy to zero",
    clampsNegativeReportedAccuracyToZero,
  );

  /** Clamps a negative reported accuracy to zero. */
  async function clampsNegativeReportedAccuracyToZero(): Promise<void> {
    await render(
      <LocationBar
        state={{
          position: {
            accuracy: -3,
            heading: null,
            latitude: 1,
            longitude: 2,
          },
          status: "connected",
        }}
      />,
    );

    expect(
      screen.getByText("1.00000 N · 2.00000 E · précision 0 m"),
    ).toBeOnTheScreen();
  }

  test("invokes an available row action", invokesAvailableRowAction);

  /** Invokes an available row action. */
  async function invokesAvailableRowAction(): Promise<void> {
    const onAction = jest.fn();
    await render(
      <LocationBar
        onAction={onAction}
        state={{ status: "permissionRequired" }}
      />,
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: /autorisation requise/i,
      }),
    );

    expect(onAction).toHaveBeenCalledTimes(1);
  }

  test.each([
    ["connected", "réelle"],
    ["mocked", "simulée"],
  ] as const)("centers a %s position", recentersDisplayedLocation);

  /** Real and simulated locations must share the same camera action. */ async function recentersDisplayedLocation(
    status: "connected" | "mocked",
    locationKind: "réelle" | "simulée",
  ): Promise<void> {
    const onCenter = jest.fn();
    await render(
      <LocationBar
        onCenter={onCenter}
        state={{
          position: {
            accuracy: 3,
            heading: 90,
            latitude: 48,
            longitude: 2,
          },
          status,
        }}
      />,
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: `Centrer la carte sur la position ${locationKind}`,
      }),
    );

    expect(onCenter).toHaveBeenCalledTimes(1);
  }

  test(
    "uses a compact center button on narrow screens",
    usesCompactCenterButtonOnNarrowScreens,
  );

  /** Uses a compact center button on narrow screens. */
  async function usesCompactCenterButtonOnNarrowScreens(): Promise<void> {
    mockColorScheme = "dark";
    mockWindowWidth = 380;

    await render(
      <LocationBar
        onCenter={jest.fn()}
        state={{
          position: {
            accuracy: 1,
            heading: null,
            latitude: 1,
            longitude: 2,
          },
          status: "connected",
        }}
      />,
    );

    expect(screen.getByTestId("center-location")).toBeOnTheScreen();
    expect(screen.queryByText("Centrer")).toBeNull();
  }

  test(
    "respects a larger bottom safe-area inset",
    respectsLargerBottomSafeAreaInset,
  );

  /** Respects a larger bottom safe-area inset. */
  async function respectsLargerBottomSafeAreaInset(): Promise<void> {
    mockSafeAreaBottom = 24;

    await render(<LocationBar state={{ status: "checking" }} />);

    expect(
      screen.getByLabelText("Position réelle, vérification en cours").parent
        ?.parent,
    ).toHaveStyle({ paddingBottom: 24 });
  }

  test(
    "starts from the accessible idle action",
    startsFromAccessibleIdleAction,
  );

  /** Starts from the accessible idle action. */
  async function startsFromAccessibleIdleAction(): Promise<void> {
    const onSimulationPress = jest.fn();
    await render(
      <LocationBar
        onSimulationPress={onSimulationPress}
        showSimulationAction
        simulation={{ status: "idle" }}
        state={{
          position: {
            accuracy: 3,
            heading: null,
            latitude: 48,
            longitude: 2,
          },
          status: "connected",
        }}
      />,
    );

    const action = screen.getByRole("button", {
      name: "Démarrer la simulation",
    });
    expect(screen.getByTestId("simulation-primary-action")).toBeOnTheScreen();
    expect(action).toHaveProp("aria-pressed", false);
    expect(action).not.toBeBusy();
    expect(action).toHaveProp(
      "className",
      expect.stringContaining("border-text-primary bg-primary"),
    );

    await fireEvent.press(action);

    expect(screen.getByText("Position réelle")).toBeOnTheScreen();
    expect(onSimulationPress).toHaveBeenCalledTimes(1);
    expect(action).toHaveProp("aria-pressed", false);
    expect(action).not.toBeBusy();
  }

  test("uses the dark primary-action palette", usesDarkPrimaryActionPalette);

  /** Uses the dark primary-action palette. */
  async function usesDarkPrimaryActionPalette(): Promise<void> {
    mockColorScheme = "dark";
    await render(
      <LocationBar
        onSimulationPress={jest.fn()}
        showSimulationAction
        simulation={{ status: "idle" }}
        state={{ status: "checking" }}
      />,
    );
    const darkAction = screen.getByRole("button", {
      name: "Démarrer la simulation",
    });
    expect(darkAction).toHaveProp(
      "className",
      expect.stringContaining("active:bg-text-primary"),
    );
  }

  test(
    "defines inverted pressed feedback for both themes",
    definesInvertedPressedFeedbackForBothThemes,
  );

  /** Defines inverted pressed feedback for both themes. */
  function definesInvertedPressedFeedbackForBothThemes(): void {
    expect(simulationActionPalette("light")).toMatchObject({
      foreground: "#0A0A0A",
      pressedForeground: "#FFFFFF",
    });
    expect(simulationActionPalette("dark")).toMatchObject({
      foreground: "#FAF9F6",
      pressedForeground: "#10100F",
    });
  }

  test(
    "keeps the simulation action inside the safe-area-aware bar",
    keepsSimulationActionInsideSafeAreaAwareBar,
  );

  /** Keeps the simulation action inside the safe-area-aware bar. */
  async function keepsSimulationActionInsideSafeAreaAwareBar(): Promise<void> {
    mockSafeAreaBottom = 24;
    await render(
      <LocationBar
        onSimulationPress={jest.fn()}
        showSimulationAction
        simulation={{ status: "idle" }}
        state={{ status: "checking" }}
      />,
    );

    expect(screen.getByTestId("simulation-primary-action").parent).toHaveStyle({
      paddingBottom: 24,
    });
  }

  test("shows busy, running, and stop states", showsBusyRunningAndStopStates);

  /** Shows busy, running, and stop states. */
  async function showsBusyRunningAndStopStates(): Promise<void> {
    const onSimulationPress = jest.fn();
    const props = {
      onSimulationPress,
      showSimulationAction: true,
      state: { status: "checking" } as const,
    };
    const view = await render(
      <LocationBar {...props} simulation={{ status: "starting" }} />,
    );
    expect(
      screen.getByRole("button", { name: "Activation en cours" }),
    ).toBeBusy();
    expect(
      screen.getByRole("button", { name: "Activation en cours" }),
    ).toBeDisabled();

    await view.rerender(
      <LocationBar {...props} simulation={{ status: "canceling" }} />,
    );
    expect(screen.getByRole("button", { name: "Arrêt en cours" })).toBeBusy();
    expect(screen.getAllByText("Arrêt en cours")).toHaveLength(3);

    await view.rerender(
      <LocationBar {...props} simulation={{ status: "stopping" }} />,
    );
    expect(
      screen.getByRole("button", { name: "Arrêt en cours" }),
    ).toBeDisabled();

    await view.rerender(
      <LocationBar
        {...props}
        simulation={{
          status: "running",
          position: {
            accuracy: null,
            heading: null,
            latitude: 45,
            longitude: 4,
          },
        }}
      />,
    );
    expect(screen.getByText("Position simulée")).toBeOnTheScreen();
    expect(screen.getByText("Active")).toBeOnTheScreen();
    const stop = screen.getByRole("button", { name: "Arrêter la simulation" });
    expect(stop).toHaveProp("aria-pressed", true);
    await fireEvent.press(stop);
    expect(onSimulationPress).toHaveBeenCalledTimes(1);
  }
}
