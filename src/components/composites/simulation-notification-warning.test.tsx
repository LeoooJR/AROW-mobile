import type { ReactElement } from "react";
import { advanceReactTimers } from "@/tests/advance-react-timers";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";

import { useToast } from "@/components/adapters/toast";
import {
  SimulationContext,
  type SimulationModel,
} from "@/features/simulation/simulation-context";
import SimulationNotificationWarning from "./simulation-notification-warning";

jest.mock("@gluestack-ui/core/toast/creator", () => ({
  createToastHook: () => jest.fn(),
}));

jest.mock("@/components/adapters/toast", () => ({
  ...jest.requireActual("@/components/adapters/toast"),
  useToast: jest.fn(),
}));

const show = jest.fn();
const close = jest.fn();
let foreground!: (state: AppStateStatus) => void;
const remove = jest.fn();
const model: SimulationModel = {
  notificationWarningId: 0,
  state: {
    status: "running",
    position: { latitude: 1, longitude: 2, accuracy: 0, heading: 0 },
  },
  start: jest.fn(),
  stop: jest.fn(),
  dismissStartError: jest.fn(),
};

/** Render warning events against the state a simulator would expose at that moment. */
function application(
  id: number,
  state: SimulationModel["state"] = model.state,
): ReactElement {
  return (
    <SimulationContext.Provider
      value={{
        ...model,
        notificationWarningId: id,
        state,
      }}
    >
      <SimulationNotificationWarning />
    </SimulationContext.Provider>
  );
}

beforeEach(prepareNotificationWarningFixture);

/** Set a deterministic foreground and timer state for each warning lifecycle. */
function prepareNotificationWarningFixture(): void {
  jest.useFakeTimers();
  jest.clearAllMocks();
  AppState.currentState = "active";
  jest
    .mocked(useToast)
    .mockReturnValue({ show, close, closeAll: jest.fn(), isActive: jest.fn() });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    foreground = listener;
    return { remove };
  });
}

afterEach(restoreWarningTimersAndSpies);

/** Keep fake timing and app-state spies from affecting other warning cases. */
function restoreWarningTimersAndSpies(): void {
  jest.useRealTimers();
  jest.restoreAllMocks();
}

test(
  "keeps one polite warning until dismissed and never repeats reconciliation",
  keepsOnePoliteWarningUntilDismissedAndNeverRepeatsReconciliation,
);

/** Keeps one polite warning until dismissed and never repeats reconciliation. */
async function keepsOnePoliteWarningUntilDismissedAndNeverRepeatsReconciliation(): Promise<void> {
  const view = await render(application(0));
  expect(show).not.toHaveBeenCalled();
  await view.rerender(application(1));
  expect(show).toHaveBeenCalledTimes(1);
  const config = show.mock.calls[0][0];
  expect(config).toMatchObject({
    id: "simulation-notifications-disabled",
    placement: "top",
    duration: null,
  });
  await render(config.render());
  expect(screen.getByRole("status")).toHaveProp(
    "accessibilityLiveRegion",
    "polite",
  );
  expect(screen.getByText(/^Notifications désactivées\./)).toBeOnTheScreen();
  close.mockClear();
  await advanceReactTimers(60_000);
  expect(close).not.toHaveBeenCalled();
  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "Fermer le message" }));
  expect(close).toHaveBeenCalledWith(config.id);
  await view.rerender(application(1));
  expect(show).toHaveBeenCalledTimes(1);
}

test(
  "manual dismissal uses the latest close callback without replaying the event",
  manualDismissalUsesLatestCloseCallbackWithoutReplayingEvent,
);

/** Manual dismissal uses the latest close callback without replaying the event. */
async function manualDismissalUsesLatestCloseCallbackWithoutReplayingEvent(): Promise<void> {
  const view = await render(application(1));
  const config = show.mock.calls[0][0];
  await render(config.render());
  close.mockClear();
  await advanceReactTimers(4_000);
  const nextClose = jest.fn();
  const nextShow = jest.fn();
  jest.mocked(useToast).mockReturnValue({
    show: nextShow,
    close: nextClose,
    closeAll: jest.fn(),
    isActive: jest.fn(),
  });
  await view.rerender(application(1));
  expect(close).not.toHaveBeenCalled();
  expect(nextClose).not.toHaveBeenCalled();
  expect(nextShow).not.toHaveBeenCalled();
  await advanceReactTimers(60_000);
  expect(nextClose).not.toHaveBeenCalled();
  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "Fermer le message" }));
  expect(nextClose).toHaveBeenCalledWith("simulation-notifications-disabled");
  expect(close).not.toHaveBeenCalled();
  nextClose.mockClear();
  await view.rerender(application(2));
  expect(nextShow).toHaveBeenCalledTimes(1);
  await view.unmount();
  expect(nextClose).toHaveBeenCalledTimes(1);
  await advanceReactTimers(8_000);
  expect(nextClose).toHaveBeenCalledTimes(1);
}

test(
  "new starts reuse one identifier; Stop and unmount close it",
  newStartsReuseOneIdentifierStopAndUnmountCloseIt,
);

/** New starts reuse one identifier; Stop and unmount close it. */
async function newStartsReuseOneIdentifierStopAndUnmountCloseIt(): Promise<void> {
  const view = await render(application(1));
  await advanceReactTimers(4_000);
  await view.rerender(application(1, { status: "idle" }));
  expect(close).toHaveBeenCalled();
  await view.rerender(application(2));
  expect(show.mock.calls.map(([config]) => config.id)).toEqual([
    "simulation-notifications-disabled",
    "simulation-notifications-disabled",
  ]);
  close.mockClear();
  await advanceReactTimers(4_000);
  expect(close).not.toHaveBeenCalled();
  await view.unmount();
  expect(close).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledTimes(1);
  await advanceReactTimers(8_000);
  expect(close).toHaveBeenCalledTimes(1);
}

test(
  "uncertain reconciliation preserves the warning until manual dismissal",
  uncertainReconciliationPreservesWarningUntilManualDismissal,
);

/** Uncertain reconciliation preserves the warning until manual dismissal. */
async function uncertainReconciliationPreservesWarningUntilManualDismissal(): Promise<void> {
  const view = await render(application(1));
  close.mockClear();
  await advanceReactTimers(4_000);
  await view.rerender(
    application(1, {
      status: "error",
      code: "SIMULATION_UNAVAILABLE",
      mayBeActive: true,
      origin: "reconciliation",
    }),
  );
  expect(close).not.toHaveBeenCalled();
  await advanceReactTimers(60_000);
  expect(close).not.toHaveBeenCalled();
  await view.rerender(application(1));
  expect(show).toHaveBeenCalledTimes(1);
}

test.each([{ running: true }, { running: false }])(
  "delivers a background event on return only while still running ($running)",
  deliversBackgroundWarningWhenSimulationIsStillRunning,
);

/** A stopped simulation must consume its pending warning before the app comes forward. */
async function deliversBackgroundWarningWhenSimulationIsStillRunning({
  running,
}: {
  readonly running: boolean;
}): Promise<void> {
  AppState.currentState = "background";
  const view = await render(application(1));
  expect(show).not.toHaveBeenCalled();
  if (!running) await view.rerender(application(1, { status: "idle" }));
  await act(returnToForeground);
  expect(show).toHaveBeenCalledTimes(running ? 1 : 0);

  /** Flush the native app-state event and the resulting warning update together. */
  async function returnToForeground(): Promise<void> {
    foreground("active");
  }
}
