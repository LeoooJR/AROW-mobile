import { render, screen, userEvent } from "@testing-library/react-native";

import { Railway } from "@arow/contract/domain/railway";

import MilestoneSearchStep from "./milestone-search-step";

const railway = new Railway({
  code: "893000",
  name: "Ligne de test",
  sections: [
    {
      geometry: {
        gaiaId: "section-one",
        railwayType: "Ligne classique",
        status: "present",
      },
      milestoneRange: {
        maximumLabel: "511+600",
        maximumPositionMeters: 511_600,
        minimumLabel: "499+752",
        minimumPositionMeters: 499_752,
      },
      sectionRank: 1,
    },
    {
      geometry: {
        gaiaId: "section-two",
        railwayType: "Ligne classique",
        status: "present",
      },
      milestoneRange: {
        minimumLabel: "000+005",
        minimumPositionMeters: 5,
        maximumLabel: "009+007",
        maximumPositionMeters: 9007,
      },
      sectionRank: 2,
    },
    {
      geometry: { status: "absent" },
      milestoneRange: {
        maximumLabel: "509+000",
        maximumPositionMeters: 509_000,
        minimumLabel: "509+000",
        minimumPositionMeters: 509_000,
      },
      sectionRank: 3,
    },
  ],
});

const props = {
  kilometer: "",
  metric: "",
  onKilometerChange: jest.fn(),
  onMetricChange: jest.fn(),
  onKilometerStep: jest.fn(),
  placeholderColor: "#7A7A74",
  resolution: { status: "incomplete" },
} as const;

describe(
  "MilestoneSearchStep range hint",
  registerMilestoneSearchStepRangeHintTests,
);

/** Keep range hints and controls consistent with the chosen railway section. */
function registerMilestoneSearchStepRangeHintTests(): void {
  test(
    "requests one transition per kilometer step",
    requestsOneTransitionPerKilometerStep,
  );

  /** Requests one transition per kilometer step. */
  async function requestsOneTransitionPerKilometerStep(): Promise<void> {
    const onKilometerStep = jest.fn();
    const user = userEvent.setup();
    await render(
      <MilestoneSearchStep
        {...props}
        kilometer="509"
        metric="007"
        onKilometerStep={onKilometerStep}
        selectedSection={railway.sections[0]}
      />,
    );
    await user.press(
      screen.getByRole("button", { name: "Augmenter d’un kilomètre" }),
    );
    expect(onKilometerStep).toHaveBeenLastCalledWith(1);
    await user.press(
      screen.getByRole("button", { name: "Diminuer d’un kilomètre" }),
    );
    expect(onKilometerStep).toHaveBeenLastCalledWith(-1);
  }

  interface StepAvailabilityCase {
    readonly kilometer: string;
    readonly metric: string;
    readonly decreaseDisabled: boolean;
    readonly increaseDisabled: boolean;
  }

  test.each([
    {
      kilometer: "499",
      metric: "752",
      decreaseDisabled: true,
      increaseDisabled: false,
    },
    {
      kilometer: "500",
      metric: "000",
      decreaseDisabled: true,
      increaseDisabled: false,
    },
    {
      kilometer: "500",
      metric: "752",
      decreaseDisabled: false,
      increaseDisabled: false,
    },
    {
      kilometer: "510",
      metric: "700",
      decreaseDisabled: false,
      increaseDisabled: true,
    },
    {
      kilometer: "510",
      metric: "600",
      decreaseDisabled: false,
      increaseDisabled: false,
    },
    {
      kilometer: "511",
      metric: "600",
      decreaseDisabled: false,
      increaseDisabled: true,
    },
    {
      kilometer: "",
      metric: "",
      decreaseDisabled: true,
      increaseDisabled: false,
    },
    {
      kilometer: "",
      metric: "000",
      decreaseDisabled: true,
      increaseDisabled: true,
    },
    {
      kilometer: "",
      metric: "900",
      decreaseDisabled: true,
      increaseDisabled: false,
    },
    {
      kilometer: "509",
      metric: "",
      decreaseDisabled: true,
      increaseDisabled: true,
    },
    {
      kilometer: "509",
      metric: "07",
      decreaseDisabled: true,
      increaseDisabled: true,
    },
    {
      kilometer: "9999999999999999999999",
      metric: "000",
      decreaseDisabled: true,
      increaseDisabled: true,
    },
  ] satisfies readonly StepAvailabilityCase[])(
    "disables unavailable steps for PK $kilometer+$metric",
    disablesStepsOutsideSelectedSection,
  );

  /** Keep the decrement and increment controls aligned with the full kilometre and metric input. */
  async function disablesStepsOutsideSelectedSection({
    kilometer,
    metric,
    decreaseDisabled,
    increaseDisabled,
  }: StepAvailabilityCase): Promise<void> {
    await render(
      <MilestoneSearchStep
        {...props}
        kilometer={kilometer}
        metric={metric}
        selectedSection={railway.sections[0]}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Diminuer d’un kilomètre" }),
    ).toHaveProp("accessibilityState", { disabled: decreaseDisabled });
    expect(
      screen.getByRole("button", { name: "Augmenter d’un kilomètre" }),
    ).toHaveProp("accessibilityState", { disabled: increaseDisabled });
  }

  interface KilometerStepCase {
    readonly kilometer: string;
    readonly metric: string;
    readonly increase: boolean;
    readonly expectedKilometer: string | undefined;
  }

  test.each([
    {
      kilometer: "500",
      metric: "000",
      increase: false,
      expectedKilometer: undefined,
    },
    {
      kilometer: "510",
      metric: "700",
      increase: true,
      expectedKilometer: undefined,
    },
    {
      kilometer: "500",
      metric: "752",
      increase: false,
      expectedKilometer: "499",
    },
    {
      kilometer: "510",
      metric: "600",
      increase: true,
      expectedKilometer: "511",
    },
  ] satisfies readonly KilometerStepCase[])(
    "only applies steps whose full PK remains in range ($kilometer+$metric, increase $increase)",
    appliesOnlyInRangeStep,
  );

  /** A requested kilometre change must preserve the metric offset and stay within the selected section. */
  async function appliesOnlyInRangeStep({
    kilometer,
    metric,
    increase,
    expectedKilometer,
  }: KilometerStepCase): Promise<void> {
    const onKilometerStep = jest.fn();
    const user = userEvent.setup();
    await render(
      <MilestoneSearchStep
        {...props}
        kilometer={kilometer}
        metric={metric}
        onKilometerStep={onKilometerStep}
        selectedSection={railway.sections[0]}
      />,
    );
    await user.press(
      screen.getByRole("button", {
        name: increase ? "Augmenter d’un kilomètre" : "Diminuer d’un kilomètre",
      }),
    );
    if (expectedKilometer === undefined) {
      expect(onKilometerStep).not.toHaveBeenCalled();
    } else {
      expect(onKilometerStep).toHaveBeenCalledWith(increase ? 1 : -1);
    }
  }

  test(
    "prompts for a section before selection",
    promptsForSectionBeforeSelection,
  );

  /** Prompts for a section before selection. */
  async function promptsForSectionBeforeSelection(): Promise<void> {
    await render(<MilestoneSearchStep {...props} />);

    expect(
      screen.getByText(
        "Sélectionnez une section pour connaître les repères disponibles.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Kilomètre")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Augmenter d’un kilomètre" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Diminuer d’un kilomètre" }),
    ).toBeDisabled();
  }

  test(
    "starts empty inputs at the first recorded position",
    startsEmptyInputsAtFirstRecordedPosition,
  );

  /** Starts empty inputs at the first recorded position. */
  async function startsEmptyInputsAtFirstRecordedPosition(): Promise<void> {
    const onKilometerStep = jest.fn();
    const user = userEvent.setup();
    await render(
      <MilestoneSearchStep
        {...props}
        onKilometerStep={onKilometerStep}
        selectedSection={railway.sections[1]}
      />,
    );
    await user.press(
      screen.getByRole("button", { name: "Augmenter d’un kilomètre" }),
    );
    expect(onKilometerStep).toHaveBeenCalledWith(1);
  }

  test(
    "shows recorded bounds and announces updates politely",
    showsRecordedBoundsAndAnnouncesUpdatesPolitely,
  );

  /** Shows recorded bounds and announces updates politely. */
  async function showsRecordedBoundsAndAnnouncesUpdatesPolitely(): Promise<void> {
    await render(
      <MilestoneSearchStep {...props} selectedSection={railway.sections[0]} />,
    );

    expect(
      screen.getByText("Repères disponibles : 499+752 à 511+600."),
    ).toHaveProp("aria-live", "polite");
  }

  test(
    "updates on section changes, preserves leading zeroes, and resets",
    updatesOnSectionChangesPreservesLeadingZeroesAndResets,
  );

  /** Updates on section changes, preserves leading zeroes, and resets. */
  async function updatesOnSectionChangesPreservesLeadingZeroesAndResets(): Promise<void> {
    const { rerender } = await render(
      <MilestoneSearchStep {...props} selectedSection={railway.sections[0]} />,
    );

    await rerender(
      <MilestoneSearchStep {...props} selectedSection={railway.sections[1]} />,
    );

    expect(
      screen.getByText("Repères disponibles : 000+005 à 009+007."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/499\+752/)).not.toBeOnTheScreen();

    await rerender(<MilestoneSearchStep {...props} />);

    expect(
      screen.getByText(
        "Sélectionnez une section pour connaître les repères disponibles.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/000\+005/)).not.toBeOnTheScreen();
  }

  test(
    "shows recorded bounds even without geometry",
    showsRecordedBoundsEvenWithoutGeometry,
  );

  /** Shows recorded bounds even without geometry. */
  async function showsRecordedBoundsEvenWithoutGeometry(): Promise<void> {
    await render(
      <MilestoneSearchStep {...props} selectedSection={railway.sections[2]} />,
    );

    expect(
      screen.getByText("Repères disponibles : 509+000 à 509+000."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Kilomètre")).toBeEnabled();
  }
  test("reports unavailable recorded bounds", reportsUnavailableRecordedBounds);

  /** Reports unavailable recorded bounds. */
  async function reportsUnavailableRecordedBounds(): Promise<void> {
    const empty = new Railway({
      code: "001000",
      name: "Empty",
      sections: [{ geometry: { status: "absent" }, sectionRank: 1 }],
    });
    await render(
      <MilestoneSearchStep {...props} selectedSection={empty.sections[0]} />,
    );
    expect(
      screen.getByText("Plage de repères indisponible pour cette section."),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Augmenter d’un kilomètre" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Diminuer d’un kilomètre" }),
    ).toBeDisabled();
  }
}
