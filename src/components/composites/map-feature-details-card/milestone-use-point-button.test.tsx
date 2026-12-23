import {
  fireEvent,
  render,
  screen,
  userEvent,
} from "@testing-library/react-native";
import { useColorScheme } from "react-native";
import { Milestone } from "@arow/contract/domain/milestone";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import MilestoneDetailsCard from "./milestone-details-card";

jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({
  default: jest.fn(() => "light"),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0, top: 0 }),
}));
const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("893000", 1), 509000),
  label: "509+000",
  coordinates: { latitude: 45, longitude: 4 },
});

test.each(["light", "dark"] as const)(
  "%s action selects the displayed point and exposes focus feedback",
  selectsDisplayedMilestoneExplicitly,
);

/** Selecting a map feature must not prepare a target until the operator uses the action. */ async function selectsDisplayedMilestoneExplicitly(
  theme: "light" | "dark",
): Promise<void> {
  jest.mocked(useColorScheme).mockReturnValue(theme);
  const usePoint = jest.fn(),
    close = jest.fn(),
    user = userEvent.setup();
  await render(
    <MilestoneDetailsCard
      feature={milestone}
      onClose={close}
      onUsePoint={usePoint}
      usePointDisabled={false}
    />,
  );
  const button = screen.getByRole("button", { name: "Utiliser ce point" });
  expect(button).toHaveProp(
    "accessibilityHint",
    "Sélectionne ce repère pour préparer la simulation.",
  );
  expect(screen.getByText("Utiliser ce point")).toHaveStyle({
    color: theme === "dark" ? "#0A0A0A" : "#FFFFFF",
  });
  await fireEvent(button, "focus");
  expect(button).toHaveStyle({
    outlineWidth: 3,
    outlineOffset: 2,
    outlineColor: theme === "dark" ? "#FFFFFF" : "#0A0A0A",
  });
  await fireEvent(button, "blur");
  expect(button).toHaveStyle({ outlineWidth: 0 });
  await user.press(button);
  expect(usePoint).toHaveBeenCalledWith(milestone);
  expect(close).not.toHaveBeenCalled();
  expect(screen.getByText("PK 509+000")).toBeOnTheScreen();
}

test(
  "unavailable preparation hides the action, independently of neighbour loading and failures",
  unavailablePreparationHidesActionIndependentlyOfNeighbourLoadingAndFailures,
);

/** Unavailable preparation hides the action, independently of neighbour loading and failures. */
async function unavailablePreparationHidesActionIndependentlyOfNeighbourLoadingAndFailures(): Promise<void> {
  const usePoint = jest.fn(),
    user = userEvent.setup();
  const view = await render(
    <MilestoneDetailsCard
      feature={milestone}
      onClose={jest.fn()}
      onUsePoint={usePoint}
      usePointDisabled
      loading
    />,
  );
  expect(
    screen.queryByRole("button", { name: "Utiliser ce point" }),
  ).not.toBeOnTheScreen();
  expect(screen.getByTestId("milestone-navigation")).toBeOnTheScreen();
  expect(usePoint).not.toHaveBeenCalled();
  await view.rerender(
    <MilestoneDetailsCard
      feature={milestone}
      onClose={jest.fn()}
      onUsePoint={usePoint}
      usePointDisabled={false}
      loading
    />,
  );
  await user.press(screen.getByRole("button", { name: "Utiliser ce point" }));
  await view.rerender(
    <MilestoneDetailsCard
      feature={milestone}
      onClose={jest.fn()}
      onUsePoint={usePoint}
      usePointDisabled={false}
      retryable
    />,
  );
  await user.press(screen.getByRole("button", { name: "Utiliser ce point" }));
  expect(usePoint.mock.calls).toEqual([[milestone], [milestone]]);
}

test.each(["light", "dark"] as const)(
  "%s prepared and running cards hide the redundant action in both card sizes",

  /** Avoid duplicating the target action while the simulation bar is already available. */
  async function hidesPointActionForPreparedAndRunningCards(
    theme: "light" | "dark",
  ): Promise<void> {
    jest.mocked(useColorScheme).mockReturnValue(theme);
    const user = userEvent.setup();
    const props = {
      feature: milestone,
      onClose: jest.fn(),
      onUsePoint: jest.fn(),
      showSimulationAction: true,
    };
    const view = await render(
      <MilestoneDetailsCard {...props} usePointDisabled={false} />,
    );
    expect(screen.queryByTestId("use-map-milestone")).not.toBeOnTheScreen();
    expect(screen.getByText("Coordonnées")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Réduire la fiche" }));
    expect(screen.queryByTestId("use-map-milestone")).not.toBeOnTheScreen();
    expect(screen.getByTestId("milestone-navigation")).toBeOnTheScreen();
    await view.rerender(<MilestoneDetailsCard {...props} usePointDisabled />);
    expect(
      screen.queryByRole("button", { name: "Utiliser ce point" }),
    ).not.toBeOnTheScreen();
    expect(screen.getByText("PK 509+000")).toBeOnTheScreen();
    await user.press(
      screen.getByRole("button", { name: "Développer la fiche" }),
    );
    expect(screen.queryByTestId("use-map-milestone")).not.toBeOnTheScreen();
    expect(screen.getByText("Coordonnées")).toBeOnTheScreen();
  },
);
