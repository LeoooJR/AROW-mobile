import { waitForMockCalls } from "@/tests/wait-for-mock-calls";
import { advanceReactTimers } from "@/tests/advance-react-timers";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { type ReactElement } from "react";
import { AppState, type AppStateStatus, Pressable, Text } from "react-native";

import { Milestone } from "@arow/contract/domain/milestone";
import { getMockLocationExecutor } from "@/features/simulation/mock-location";
import { prepareSimulationNotifications } from "@/features/simulation/simulation-notifications";

import SimulationProvider from "@/features/simulation/simulation-provider";
import { useSimulation } from "@/features/use-simulation";

jest.mock(
  "@/features/simulation/simulation-notifications",
  /** Exercise notification readiness independently of the Android prompt. */
  function mockSimulationNotifications(): Pick<
    typeof import("@/features/simulation/simulation-notifications"),
    "prepareSimulationNotifications"
  > {
    return {
      prepareSimulationNotifications: jest.fn(),
    };
  },
);

jest.mock(
  "@/features/simulation/mock-location",
  /** Allow each simulation case to control the native executor response. */
  function mockSimulationExecutor(): Pick<
    typeof import("@/features/simulation/mock-location"),
    "getMockLocationExecutor"
  > {
    return {
      getMockLocationExecutor: jest.fn(),
    };
  },
);

const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
  coordinates: { latitude: 45.74744, longitude: 4.85933 },
  label: "509+000",
});
const runningSnapshot = {
  latitude: 45.74744,
  longitude: 4.85933,
  status: "running" as const,
};
const executor = {
  checkReadiness: jest.fn(),
  getSnapshot: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
};

/** Observe simulator state and drive start/stop through rendered controls. */
function Consumer(): ReactElement {
  const { notificationWarningId, start, state, stop } = useSimulation();
  return (
    <>
      <Text>{state.status}</Text>
      <Text testID="simulation-error-code">
        {state.status === "error" ? state.code : ""}
      </Text>
      <Text testID="notification-warning-id">{notificationWarningId}</Text>
      <Pressable
        accessibilityLabel="Start simulation"
        accessibilityRole="button"
        onPress={startAtFixtureMilestone}
      >
        <Text>Start</Text>
      </Pressable>
      <Pressable
        accessibilityLabel="Stop simulation"
        accessibilityRole="button"
        onPress={stop}
      >
        <Text>Stop</Text>
      </Pressable>
    </>
  );

  /** Start this consumer at the point used by the native executor fixture. */
  function startAtFixtureMilestone(): void {
    start(milestone);
  }
}

/** Deliver the foreground event the native subscription registered for this provider. */
async function resumeSimulationProvider(
  onAppStateChange: (state: AppStateStatus) => void,
): Promise<void> {
  await act(notifyForeground);

  /** Flush the provider's reconciliation work within React's effect boundary. */
  function notifyForeground(): void {
    onAppStateChange("active");
  }
}

/** Allow settled executor promises to publish their pending React updates. */
async function flushProviderUpdates(): Promise<void> {
  await act(waitForExecutorMicrotask);

  /** Yield within act so assertions observe state after executor completion. */
  function waitForExecutorMicrotask(): Promise<void> {
    return Promise.resolve();
  }
}

/** Keep the same provider mounted while the test changes consumer visibility. */
function simulationProviderFixture({
  showConsumer,
}: {
  readonly showConsumer: boolean;
}): ReactElement {
  return (
    <SimulationProvider>{showConsumer && <Consumer />}</SimulationProvider>
  );
}

describe("SimulationProvider", registerSimulationProviderTests);

/** Keep ownership, native reconciliation, and warnings consistent across React lifecycle changes. */
function registerSimulationProviderTests(): void {
  beforeEach(prepareAndroidSimulationExecutor);

  /** Keep simulator ownership tests isolated from earlier platform and executor state. */
  function prepareAndroidSimulationExecutor(): void {
    process.env.EXPO_OS = "android";
    jest.clearAllMocks();
    jest.spyOn(AppState, "addEventListener").mockReturnValue({
      remove: jest.fn(),
    });
    jest.mocked(getMockLocationExecutor).mockResolvedValue(executor);
    executor.checkReadiness.mockResolvedValue({ ready: true });
    jest.mocked(prepareSimulationNotifications).mockResolvedValue({
      notificationVisible: true,
    });
    executor.getSnapshot.mockResolvedValue({ status: "stopped" });
    executor.start.mockResolvedValue(runningSnapshot);
    executor.stop.mockResolvedValue({ status: "stopped" });
  }

  test.each([{ visible: true }, { visible: false }])(
    "a background start warns only when notification visibility is false ($visible)",

    /** Keep hidden simulation feedback dependent on the observed Android notification visibility. */
    async function warnsForHiddenBackgroundSimulation({
      visible,
    }: {
      readonly visible: boolean;
    }): Promise<void> {
      const previousState = AppState.currentState;
      const actual = jest.requireActual<
        typeof import("./simulation-notifications")
      >("./simulation-notifications");
      const visibility = jest.fn().mockResolvedValue(visible);
      jest
        .mocked(prepareSimulationNotifications)
        .mockImplementationOnce((isCurrent) =>
          actual.prepareSimulationNotifications(isCurrent, visibility),
        );
      executor.start.mockImplementationOnce(async () => {
        AppState.currentState = "background";
        return runningSnapshot;
      });
      try {
        AppState.currentState = "active";
        const view = await render(
          simulationProviderFixture({ showConsumer: true }),
        );
        await waitForMockCalls(executor.getSnapshot, 1);
        executor.getSnapshot.mockResolvedValue(runningSnapshot);
        await fireEvent.press(
          screen.getByRole("button", { name: "Start simulation" }),
        );
        expect(await screen.findByText("running")).toBeOnTheScreen();
        expect(visibility).toHaveBeenCalledTimes(1);
        AppState.currentState = "active";
        const onAppStateChange = jest.mocked(AppState.addEventListener).mock
          .calls[0][1];
        await resumeSimulationProvider(onAppStateChange);
        await waitForMockCalls(executor.getSnapshot, 2);
        expect(screen.getByTestId("notification-warning-id")).toHaveTextContent(
          visible ? "0" : "1",
        );
        expect(screen.getByText("running")).toBeOnTheScreen();
        await view.unmount();
      } finally {
        AppState.currentState = previousState;
      }
    },
  );

  test(
    "keeps one start operation when the screen remounts during native start",
    keepsOneStartOperationWhenScreenRemountsDuringNativeStart,
  );

  /** Keeps one start operation when the screen remounts during native start. */
  async function keepsOneStartOperationWhenScreenRemountsDuringNativeStart(): Promise<void> {
    const { promise: pendingStart, resolve: completeStart } =
      Promise.withResolvers<typeof runningSnapshot>();
    executor.start.mockReturnValue(pendingStart);
    const view = await render(
      simulationProviderFixture({ showConsumer: true }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Start simulation" }),
    );
    expect(await screen.findByText("starting")).toBeOnTheScreen();

    await view.rerender(simulationProviderFixture({ showConsumer: false }));
    completeStart(runningSnapshot);
    await waitForMockCalls(executor.start, 1);
    await view.rerender(simulationProviderFixture({ showConsumer: true }));
    expect(await screen.findByText("running")).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Start simulation" }),
    );
    expect(executor.checkReadiness).toHaveBeenCalledTimes(1);
    expect(executor.start).toHaveBeenCalledTimes(1);
    await fireEvent.press(
      screen.getByRole("button", { name: "Stop simulation" }),
    );
    expect(await screen.findByText("idle")).toBeOnTheScreen();
    expect(executor.stop).toHaveBeenCalledTimes(1);
  }

  test(
    "finishes cleanup after the screen closes and exposes idle on remount",
    finishesCleanupAfterScreenClosesAndExposesIdleOnRemount,
  );

  /** Finishes cleanup after the screen closes and exposes idle on remount. */
  async function finishesCleanupAfterScreenClosesAndExposesIdleOnRemount(): Promise<void> {
    const { promise: pendingStop, resolve: completeStop } =
      Promise.withResolvers<{ status: "stopped" }>();
    executor.stop.mockReturnValue(pendingStop);
    const view = await render(
      simulationProviderFixture({ showConsumer: true }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Start simulation" }),
    );
    expect(await screen.findByText("running")).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Stop simulation" }),
    );
    expect(screen.getByText("stopping")).toBeOnTheScreen();

    await view.rerender(simulationProviderFixture({ showConsumer: false }));
    completeStop({ status: "stopped" });
    await view.rerender(simulationProviderFixture({ showConsumer: true }));
    expect(await screen.findByText("idle")).toBeOnTheScreen();
    expect(executor.stop).toHaveBeenCalledTimes(1);
  }

  test(
    "owns one foreground listener and keeps reconciling without a screen",
    ownsOneForegroundListenerAndKeepsReconcilingWithoutScreen,
  );

  /** Owns one foreground listener and keeps reconciling without a screen. */
  async function ownsOneForegroundListenerAndKeepsReconcilingWithoutScreen(): Promise<void> {
    const addEventListener = jest.spyOn(AppState, "addEventListener");
    const setInterval = jest.spyOn(global, "setInterval");
    const view = await render(
      simulationProviderFixture({ showConsumer: true }),
    );
    await waitForMockCalls(executor.getSnapshot, 1);
    expect(jest.mocked(prepareSimulationNotifications)).not.toHaveBeenCalled();
    await fireEvent.press(
      screen.getByRole("button", { name: "Start simulation" }),
    );
    expect(await screen.findByText("running")).toBeOnTheScreen();
    executor.getSnapshot.mockResolvedValue(runningSnapshot);

    await view.rerender(simulationProviderFixture({ showConsumer: false }));
    expect(addEventListener).toHaveBeenCalledTimes(1);
    const onAppStateChange = addEventListener.mock.calls[0][1];
    await resumeSimulationProvider(onAppStateChange);
    await waitForMockCalls(executor.getSnapshot, 2);
    expect(screen.queryByText("idle")).toBeNull();

    const poll = setInterval.mock.calls.find(([, delay]) => delay === 2_000);
    expect(poll).toBeDefined();
    await act(async () => {
      poll?.[0]();
      await Promise.resolve();
    });
    expect(executor.getSnapshot).toHaveBeenCalledTimes(3);
    expect(jest.mocked(prepareSimulationNotifications)).toHaveBeenCalledTimes(
      1,
    );

    await view.rerender(simulationProviderFixture({ showConsumer: true }));
    expect(screen.getByText("running")).toBeOnTheScreen();
    expect(addEventListener).toHaveBeenCalledTimes(1);
    const remove = jest.spyOn(addEventListener.mock.results[0].value, "remove");
    await view.unmount();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(executor.stop).not.toHaveBeenCalled();
    addEventListener.mockRestore();
    setInterval.mockRestore();
  }

  test(
    "expires an inactive failed start after five seconds across screen remounts",
    expiresInactiveFailedStartAfterFiveSecondsAcrossScreenRemounts,
  );

  /** Expires an inactive failed start after five seconds across screen remounts. */
  async function expiresInactiveFailedStartAfterFiveSecondsAcrossScreenRemounts(): Promise<void> {
    const view = await render(
      simulationProviderFixture({ showConsumer: true }),
    );
    await waitForMockCalls(executor.getSnapshot, 1);
    executor.checkReadiness.mockResolvedValue({
      code: "MOCK_PROVIDER_NOT_SELECTED",
      ready: false,
    });
    jest.useFakeTimers();
    try {
      await fireEvent.press(
        screen.getByRole("button", { name: "Start simulation" }),
      );
      await flushProviderUpdates();
      expect(screen.getByText("error")).toBeOnTheScreen();
      await view.rerender(simulationProviderFixture({ showConsumer: false }));
      await advanceReactTimers(4_999);
      await view.rerender(simulationProviderFixture({ showConsumer: true }));
      expect(screen.getByText("error")).toBeOnTheScreen();
      await advanceReactTimers(1);
      expect(screen.getByText("idle")).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  }

  test.each([
    { code: "LOCATION_SERVICES_DISABLED", ownsProviders: false },
    { code: "MOCK_PROVIDER_NOT_SELECTED", ownsProviders: false },
    { code: "MOCK_PROVIDER_NOT_SELECTED", ownsProviders: true },
  ])(
    "keeps $code visible across remount and foreground return (ownership $ownsProviders)",

    /** An unresolved native interruption must remain visible after the consumer returns. */
    async function retainsInterruptionThroughProviderRemount({
      code,
      ownsProviders,
    }: {
      readonly code: string;
      readonly ownsProviders: boolean;
    }): Promise<void> {
      const view = await render(
        simulationProviderFixture({ showConsumer: true }),
      );
      await waitForMockCalls(executor.getSnapshot, 1);
      jest.useFakeTimers();
      try {
        await fireEvent.press(
          screen.getByRole("button", { name: "Start simulation" }),
        );
        await flushProviderUpdates();
        expect(screen.getByText("running")).toBeOnTheScreen();
        executor.getSnapshot.mockResolvedValue({
          status: "error",
          code,
          ownsProviders,
        });
        await advanceReactTimers(2_000);
        expect(screen.getByText("error")).toBeOnTheScreen();
        await view.rerender(simulationProviderFixture({ showConsumer: false }));
        await advanceReactTimers(6_000);
        await view.rerender(simulationProviderFixture({ showConsumer: true }));
        const onAppStateChange = jest.mocked(AppState.addEventListener).mock
          .calls[0][1];
        await resumeSimulationProvider(onAppStateChange);
        expect(screen.getByText("error")).toBeOnTheScreen();
        expect(screen.getByTestId("simulation-error-code")).toHaveTextContent(
          code,
        );
        expect(executor.start).toHaveBeenCalledTimes(1);
      } finally {
        await view.unmount();
        jest.useRealTimers();
      }
    },
  );

  test(
    "cancels the old timeout on retry and never expires cleanup errors",
    cancelsOldTimeoutOnRetryAndNeverExpiresCleanupErrors,
  );

  /** Cancels the old timeout on retry and never expires cleanup errors. */
  async function cancelsOldTimeoutOnRetryAndNeverExpiresCleanupErrors(): Promise<void> {
    const view = await render(
      simulationProviderFixture({ showConsumer: true }),
    );
    await waitForMockCalls(executor.getSnapshot, 1);
    executor.checkReadiness.mockResolvedValueOnce({
      code: "MOCK_PROVIDER_NOT_SELECTED",
      ready: false,
    });
    jest.useFakeTimers();
    try {
      await fireEvent.press(
        screen.getByRole("button", { name: "Start simulation" }),
      );
      await flushProviderUpdates();
      expect(screen.getByText("error")).toBeOnTheScreen();
      await advanceReactTimers(1_000);
      await fireEvent.press(
        screen.getByRole("button", { name: "Start simulation" }),
      );
      await flushProviderUpdates();
      expect(screen.getByText("running")).toBeOnTheScreen();
      executor.getSnapshot.mockResolvedValue(runningSnapshot);
      await advanceReactTimers(4_000);
      expect(screen.getByText("running")).toBeOnTheScreen();

      executor.stop.mockResolvedValue({
        code: "CLEANUP_FAILED",
        ownsProviders: false,
        status: "error",
      });
      await fireEvent.press(
        screen.getByRole("button", { name: "Stop simulation" }),
      );
      await flushProviderUpdates();
      expect(screen.getByText("error")).toBeOnTheScreen();
      await advanceReactTimers(5_000);
      expect(screen.getByText("error")).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
      await view.unmount();
    }
  }

  test(
    "does not expire an active-provider start error",
    doesNotExpireActiveProviderStartError,
  );

  /** Does not expire an active-provider start error. */
  async function doesNotExpireActiveProviderStartError(): Promise<void> {
    const view = await render(
      simulationProviderFixture({ showConsumer: true }),
    );
    await waitForMockCalls(executor.getSnapshot, 1);
    executor.start.mockResolvedValue({
      code: "APPLY_FAILED",
      ownsProviders: true,
      status: "error",
    });
    jest.useFakeTimers();
    try {
      await fireEvent.press(
        screen.getByRole("button", { name: "Start simulation" }),
      );
      await flushProviderUpdates();
      expect(screen.getByText("error")).toBeOnTheScreen();
      await advanceReactTimers(5_000);
      expect(screen.getByText("error")).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
      await view.unmount();
    }
  }

  test(
    "clears a pending error timeout when the provider unmounts",
    clearsPendingErrorTimeoutWhenProviderUnmounts,
  );

  /** Clears a pending error timeout when the provider unmounts. */
  async function clearsPendingErrorTimeoutWhenProviderUnmounts(): Promise<void> {
    const view = await render(
      simulationProviderFixture({ showConsumer: true }),
    );
    await waitForMockCalls(executor.getSnapshot, 1);
    executor.checkReadiness.mockResolvedValue({
      code: "MOCK_PROVIDER_NOT_SELECTED",
      ready: false,
    });
    const clearTimeout = jest.spyOn(global, "clearTimeout");
    try {
      await fireEvent.press(
        screen.getByRole("button", { name: "Start simulation" }),
      );
      expect(await screen.findByText("error")).toBeOnTheScreen();
      await view.unmount();
      expect(clearTimeout).toHaveBeenCalled();
    } finally {
      clearTimeout.mockRestore();
    }
  }
}
