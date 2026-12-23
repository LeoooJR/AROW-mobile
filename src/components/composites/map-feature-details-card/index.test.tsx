import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { render, screen, userEvent } from "@testing-library/react-native";

import { Milestone } from "@arow/contract/domain/milestone";
import { Railway } from "@arow/contract/domain/railway";

import RailwayDetailsCard from "./railway-details-card";
import MilestoneDetailsCard from "./milestone-details-card";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ bottom: 24, left: 0, right: 0, top: 0 }),
}));

const railwayLine = new Railway({
  code: "340311",
  name: "Raccordement de Rouen-Martainville",
  sections: [
    {
      geometry: {
        gaiaId: "4718490e-6665-11e3-afff-01f464e0362d",
        railwayType: "Raccordement",
        status: "present",
      },
      sectionRank: 1,
    },
  ],
});
const railway = railwayLine.sections[0];

const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("001000", 1), 241_000),
  coordinates: { latitude: 45.74491, longitude: 4.86234 },
  label: "241+000",
});

describe("MapFeatureDetailsCard", registerMapFeatureDetailsCardTests);

/** Cover both railway and milestone details without requiring native map rendering. */
function registerMapFeatureDetailsCardTests(): void {
  test(
    "folds milestone metadata while keeping navigation and use-point actions available",
    foldsMilestoneMetadataWhileKeepingNavigationAndUsePointActionsAvailable,
  );

  /** Folds milestone metadata while keeping navigation and use-point actions available. */
  async function foldsMilestoneMetadataWhileKeepingNavigationAndUsePointActionsAvailable(): Promise<void> {
    const user = userEvent.setup();
    const onUsePoint = jest.fn();
    await render(
      <MilestoneDetailsCard
        feature={milestone}
        onClose={jest.fn()}
        onUsePoint={onUsePoint}
        usePointDisabled={false}
      />,
    );
    await user.press(screen.getByRole("button", { name: "Réduire la fiche" }));
    expect(screen.queryByText("Coordonnées")).not.toBeOnTheScreen();
    expect(screen.queryByText("001000")).not.toBeOnTheScreen();
    expect(screen.getByText("PK 241+000")).toBeOnTheScreen();
    expect(screen.getByTestId("milestone-navigation")).toBeOnTheScreen();
    await user.press(screen.getByTestId("use-map-milestone"));
    expect(onUsePoint).toHaveBeenCalledWith(milestone);
    expect(
      screen.getByRole("button", { name: "Développer la fiche" }),
    ).toHaveProp("accessibilityState", { expanded: false });
    await user.press(
      screen.getByRole("button", { name: "Développer la fiche" }),
    );
    expect(screen.getByText("45.74491 N · 4.86234 E")).toBeOnTheScreen();
  }

  test(
    "folds railway metadata while preserving endpoint navigation and close",
    foldsRailwayMetadataWhilePreservingEndpointNavigationAndClose,
  );

  /** Folds railway metadata while preserving endpoint navigation and close. */
  async function foldsRailwayMetadataWhilePreservingEndpointNavigationAndClose(): Promise<void> {
    const user = userEvent.setup();
    const onFirst = jest.fn();
    const onClose = jest.fn();
    await render(
      <RailwayDetailsCard
        feature={railway}
        onClose={onClose}
        onFirst={onFirst}
        onLast={jest.fn()}
        bounds={{ first: milestone, last: milestone }}
      />,
    );
    await user.press(screen.getByRole("button", { name: "Réduire la fiche" }));
    expect(screen.queryByText("340311")).not.toBeOnTheScreen();
    await user.press(screen.getByTestId("first-railway-milestone"));
    expect(onFirst).toHaveBeenCalledTimes(1);
    await user.press(
      screen.getByRole("button", { name: "Développer la fiche" }),
    );
    expect(screen.getByText("340311")).toBeOnTheScreen();
    await user.press(screen.getByTestId("close-map-feature-details"));
    expect(onClose).toHaveBeenCalledTimes(1);
  }

  test(
    "exposes enabled endpoint labels and independent callbacks",
    exposesEnabledEndpointLabelsAndIndependentCallbacks,
  );

  /** Exposes enabled endpoint labels and independent callbacks. */
  async function exposesEnabledEndpointLabelsAndIndependentCallbacks(): Promise<void> {
    const first = jest.fn(),
      last = jest.fn();
    const user = userEvent.setup();
    await render(
      <RailwayDetailsCard
        feature={railway}
        onClose={jest.fn()}
        onFirst={first}
        onLast={last}
        bounds={{ first: milestone, last: milestone }}
      />,
    );
    await user.press(
      screen.getByRole("button", {
        name: "Centrer la carte sur le premier repère, 241+000",
      }),
    );
    await user.press(
      screen.getByRole("button", {
        name: "Centrer la carte sur le dernier repère, 241+000",
      }),
    );
    expect(first).toHaveBeenCalledTimes(1);
    expect(last).toHaveBeenCalledTimes(1);
    expect(screen.getByText("241+000 → 241+000")).toBeOnTheScreen();
  }
  test(
    "disables missing and loading endpoints but enables error recovery",
    disablesMissingAndLoadingEndpointsButEnablesErrorRecovery,
  );

  /** Disables missing and loading endpoints but enables error recovery. */
  async function disablesMissingAndLoadingEndpointsButEnablesErrorRecovery(): Promise<void> {
    const props = {
      feature: railway,
      onClose: jest.fn(),
      onFirst: jest.fn(),
      onLast: jest.fn(),
    };
    const { rerender } = await render(<RailwayDetailsCard {...props} />);
    expect(screen.getByText("Aucun repère enregistré")).toBeOnTheScreen();
    expect(screen.getByTestId("first-railway-milestone")).toBeDisabled();
    expect(screen.getByTestId("last-railway-milestone")).toBeDisabled();
    await rerender(<RailwayDetailsCard {...props} retryable />);
    expect(screen.getByText("Plage de repères indisponible")).toBeOnTheScreen();
    expect(screen.getByTestId("first-railway-milestone")).toBeEnabled();
    await rerender(<RailwayDetailsCard {...props} retryable loading />);
    expect(screen.getByText("Chargement des repères…")).toBeOnTheScreen();
    expect(screen.getByTestId("first-railway-milestone")).toBeDisabled();
  }
  test(
    "shows compact operational railway metadata",
    showsCompactOperationalRailwayMetadata,
  );

  /** Shows compact operational railway metadata. */
  async function showsCompactOperationalRailwayMetadata(): Promise<void> {
    await render(
      <RailwayDetailsCard
        feature={railway}
        onClose={jest.fn()}
        onFirst={jest.fn()}
        onLast={jest.fn()}
      />,
    );

    expect(screen.getByText("Raccordement")).toBeOnTheScreen();
    expect(
      screen.getByText("Raccordement de Rouen-Martainville"),
    ).toBeOnTheScreen();
    expect(screen.getByText("340311")).toBeOnTheScreen();
    expect(screen.getByText("1")).toBeOnTheScreen();
    expect(screen.getByText("Aucun repère enregistré")).toBeOnTheScreen();
    expect(screen.queryByText("Coordonnées")).not.toBeOnTheScreen();
  }

  test(
    "shows a milestone with its parent section and coordinates",
    showsMilestoneWithItsParentSectionAndCoordinates,
  );

  /** Shows a milestone with its parent section and coordinates. */
  async function showsMilestoneWithItsParentSectionAndCoordinates(): Promise<void> {
    await render(
      <MilestoneDetailsCard
        feature={milestone}
        onClose={jest.fn()}
        onUsePoint={jest.fn()}
        usePointDisabled={false}
      />,
    );

    expect(screen.getByText("Point kilométrique")).toBeOnTheScreen();
    expect(screen.getByText("PK 241+000")).toBeOnTheScreen();
    expect(screen.getByText("001000")).toBeOnTheScreen();
    expect(screen.getByText("1")).toBeOnTheScreen();
    expect(screen.getByText("241+000")).toBeOnTheScreen();
    expect(screen.getByText("45.74491 N · 4.86234 E")).toBeOnTheScreen();
  }

  test(
    "formats coordinates in the southern and western hemispheres",
    formatsCoordinatesInSouthernAndWesternHemispheres,
  );

  /** Formats coordinates in the southern and western hemispheres. */
  async function formatsCoordinatesInSouthernAndWesternHemispheres(): Promise<void> {
    await render(
      <MilestoneDetailsCard
        onUsePoint={jest.fn()}
        usePointDisabled={false}
        feature={
          new Milestone({
            id: new MilestoneId(
              new RailwaySectionId(milestone.lineCode, milestone.sectionRank),
              milestone.positionMeters,
            ),
            coordinates: { latitude: -12.5, longitude: -3.25 },
            label: milestone.label,
          })
        }
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText("12.50000 S · 3.25000 W")).toBeOnTheScreen();
  }

  test("exposes an accessible close action", exposesAccessibleCloseAction);

  /** Exposes an accessible close action. */
  async function exposesAccessibleCloseAction(): Promise<void> {
    const onClose = jest.fn();
    const user = userEvent.setup();
    await render(
      <RailwayDetailsCard
        feature={railway}
        onClose={onClose}
        onFirst={jest.fn()}
        onLast={jest.fn()}
      />,
    );

    await user.press(
      screen.getByRole("button", {
        name: "Fermer les informations de l’élément cartographique",
      }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
  }

  test(
    "moves above an expanded simulation control bar",
    movesAboveExpandedSimulationControlBar,
  );

  /** Moves above an expanded simulation control bar. */
  async function movesAboveExpandedSimulationControlBar(): Promise<void> {
    const { rerender } = await render(
      <MilestoneDetailsCard
        feature={milestone}
        onClose={jest.fn()}
        onUsePoint={jest.fn()}
        usePointDisabled={false}
      />,
    );

    expect(screen.getByTestId("map-feature-details-card")).toHaveStyle({
      bottom: 110,
    });

    await rerender(
      <MilestoneDetailsCard
        onUsePoint={jest.fn()}
        usePointDisabled={false}
        feature={milestone}
        onClose={jest.fn()}
        showSimulationAction
      />,
    );

    expect(screen.getByTestId("map-feature-details-card")).toHaveStyle({
      bottom: 177,
    });

    await rerender(
      <MilestoneDetailsCard
        onUsePoint={jest.fn()}
        usePointDisabled={false}
        feature={milestone}
        onClose={jest.fn()}
        bottomOffset={240}
      />,
    );
    expect(screen.getByTestId("map-feature-details-card")).toHaveStyle({
      bottom: 240,
    });
  }
}
