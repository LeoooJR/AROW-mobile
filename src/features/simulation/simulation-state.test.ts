import {
  isSimulationBusy,
  isSimulationCanceling,
  isSimulationDismissibleError,
  isSimulationError,
  isSimulationRunning,
  isSimulationStarted,
  isSimulationStarting,
  isSimulationStopped,
  isSimulationStopRequired,
  type SimulationState,
} from "./simulation-state";

const position = { latitude: 1, longitude: 2, accuracy: null, heading: null };
const defaultFlags = {
  started: false,
  stopped: false,
  starting: false,
  error: false,
  busy: false,
  stopRequired: false,
};

interface ClassificationCase {
  readonly state: SimulationState;
  readonly expected: Readonly<Partial<typeof defaultFlags>>;
}

const cases: readonly ClassificationCase[] = [
  { state: { status: "idle" }, expected: { stopped: true } },
  { state: { status: "checking" }, expected: { busy: true } },
  { state: { status: "starting" }, expected: { starting: true, busy: true } },
  {
    state: { status: "canceling" },
    expected: { busy: true, stopRequired: true },
  },
  {
    state: { status: "running", position },
    expected: { started: true, stopRequired: true },
  },
  {
    state: { status: "stopping", position },
    expected: { started: true, busy: true, stopRequired: true },
  },
  {
    state: { status: "stopping" },
    expected: { busy: true, stopRequired: true },
  },
  {
    state: {
      status: "error",
      code: "FAILED",
      mayBeActive: false,
      origin: "start",
    },
    expected: { error: true },
  },
  {
    state: {
      status: "error",
      code: "CLEANUP_FAILED",
      mayBeActive: true,
      origin: "cleanup",
    },
    expected: { error: true, stopRequired: true },
  },
];

test.each(cases)(
  "classifies simulation state $state",
  /** Check that each lifecycle state enables the intended control and cleanup flags. */
  function classifiesSimulationState({
    state,
    expected,
  }: ClassificationCase): void {
    expect({
      started: isSimulationStarted(state),
      stopped: isSimulationStopped(state),
      starting: isSimulationStarting(state),
      error: isSimulationError(state),
      busy: isSimulationBusy(state),
      stopRequired: isSimulationStopRequired(state),
    }).toEqual({ ...defaultFlags, ...expected });
    if (isSimulationStarted(state)) expect(state.position).toEqual(position);
    expect(isSimulationRunning(state)).toBe(state.status === "running");
    expect(isSimulationCanceling(state)).toBe(state.status === "canceling");
    if (isSimulationCanceling(state)) {
      const status: "canceling" = state.status;
      expect(status).toBe("canceling");
    }
    if (isSimulationError(state)) expect(state.code).toBeDefined();
    expect(isSimulationDismissibleError(state)).toBe(
      state.status === "error" &&
        state.origin === "start" &&
        !state.mayBeActive,
    );
    if (isSimulationStopRequired(state) && state.status === "error")
      expect(state.mayBeActive || state.origin === "cleanup").toBe(true);
  },
);

test.each([
  { origin: "start", mayBeActive: true },
  { origin: "cleanup", mayBeActive: false },
  { origin: "reconciliation", mayBeActive: false },
] as const)(
  "keeps %j errors until explicitly handled",
  /** Automatic clearing must not erase a recovery action that remains relevant. */
  function retainsErrorsRequiringExplicitAction(
    error: Pick<
      Extract<SimulationState, { readonly status: "error" }>,
      "origin" | "mayBeActive"
    >,
  ): void {
    expect(
      isSimulationDismissibleError({
        status: "error",
        code: "FAILED",
        ...error,
      }),
    ).toBe(false);
  },
);
