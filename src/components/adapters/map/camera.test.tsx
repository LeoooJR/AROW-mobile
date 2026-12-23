import { render, screen } from "@testing-library/react-native";

import MapCamera from "./camera";

const mockEaseTo = jest.fn();
let mockReduceMotion = false;

jest.mock("react-native-reanimated", () => ({
  useReducedMotion: () => mockReduceMotion,
}));

jest.mock("@maplibre/maplibre-react-native", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    Camera: React.forwardRef(function MockCamera(
      props: Record<string, unknown>,
      ref: React.ForwardedRef<{ easeTo: typeof mockEaseTo }>,
    ) {
      React.useImperativeHandle(ref, () => ({ easeTo: mockEaseTo }));
      return <View {...props} />;
    }),
  };
});

describe("MapCamera", registerMapCameraTests);

/** Compare explicit focus requests with continuous position changes using a deterministic renderer. */
function registerMapCameraTests(): void {
  beforeEach(resetCameraMotionFixture);

  /** Verify each camera request from a clean animation history and standard motion preference. */
  function resetCameraMotionFixture(): void {
    mockEaseTo.mockClear();
    mockReduceMotion = false;
  }

  test(
    "starts at the world view without a location",
    startsAtWorldViewWithoutLocation,
  );

  /** Starts at the world view without a location. */
  async function startsAtWorldViewWithoutLocation(): Promise<void> {
    await render(<MapCamera />);

    expect(screen.getByTestId("arow-map-camera")).toHaveProp("center", [0, 0]);
    expect(screen.getByTestId("arow-map-camera")).toHaveProp("zoom", 0);
    expect(screen.getByTestId("arow-map-camera")).toHaveProp("duration", 700);
  }

  test("starts on a supplied location", startsOnSuppliedLocation);

  /** Starts on a supplied location. */
  async function startsOnSuppliedLocation(): Promise<void> {
    await render(
      <MapCamera location={{ latitude: 48.8584, longitude: 2.2945 }} />,
    );

    expect(screen.getByTestId("arow-map-camera")).toHaveProp(
      "center",
      [2.2945, 48.8584],
    );
    expect(screen.getByTestId("arow-map-camera")).toHaveProp("zoom", 15);
  }

  test(
    "updates its declarative target when location availability changes",
    updatesItsDeclarativeTargetWhenLocationAvailabilityChanges,
  );

  /** Updates its declarative target when location availability changes. */
  async function updatesItsDeclarativeTargetWhenLocationAvailabilityChanges(): Promise<void> {
    const view = await render(<MapCamera />);

    await view.rerender(
      <MapCamera location={{ latitude: 45.764, longitude: 4.8357 }} />,
    );
    expect(screen.getByTestId("arow-map-camera")).toHaveProp(
      "center",
      [4.8357, 45.764],
    );

    await view.rerender(<MapCamera />);
    expect(screen.getByTestId("arow-map-camera")).toHaveProp("center", [0, 0]);
  }

  test(
    "animates an explicit recenter request",
    animatesExplicitRecenterRequest,
  );

  /** Animates an explicit recenter request. */
  async function animatesExplicitRecenterRequest(): Promise<void> {
    const location = { latitude: 47.2184, longitude: -1.5536 };
    const view = await render(
      <MapCamera location={location} recenterRequest={0} />,
    );

    await view.rerender(<MapCamera location={location} recenterRequest={1} />);

    expect(mockEaseTo).toHaveBeenCalledWith({
      bearing: 0,
      center: [-1.5536, 47.2184],
      duration: 700,
      easing: "ease",
      pitch: 0,
      zoom: 15,
    });
    expect(screen.getByTestId("arow-map-camera")).toHaveProp(
      "center",
      [-1.5536, 47.2184],
    );
  }

  test(
    "focuses the same searched milestone for every changed request",
    focusesSameSearchedMilestoneForEveryChangedRequest,
  );

  /** Focuses the same searched milestone for every changed request. */
  async function focusesSameSearchedMilestoneForEveryChangedRequest(): Promise<void> {
    const focusLocation = { latitude: 45.74744, longitude: 4.85933 };
    const view = await render(
      <MapCamera focusLocation={focusLocation} focusRequest={0} />,
    );

    await view.rerender(
      <MapCamera focusLocation={focusLocation} focusRequest={1} />,
    );
    await view.rerender(
      <MapCamera focusLocation={focusLocation} focusRequest={2} />,
    );

    expect(mockEaseTo).toHaveBeenCalledTimes(2);
    expect(mockEaseTo).toHaveBeenLastCalledWith({
      bearing: 0,
      center: [4.85933, 45.74744],
      duration: 700,
      easing: "ease",
      pitch: 0,
      zoom: 15,
    });
    expect(screen.getByTestId("arow-map-camera")).toHaveProp(
      "center",
      [4.85933, 45.74744],
    );
  }

  test(
    "keeps searched milestone focus when location later becomes available",
    keepsSearchedMilestoneFocusWhenLocationLaterBecomesAvailable,
  );

  /** Keeps searched milestone focus when location later becomes available. */
  async function keepsSearchedMilestoneFocusWhenLocationLaterBecomesAvailable(): Promise<void> {
    const focusLocation = { latitude: -12.5, longitude: -3.25 };
    const location = { latitude: 45.764, longitude: 4.8357 };
    const view = await render(
      <MapCamera focusLocation={focusLocation} focusRequest={0} />,
    );

    await view.rerender(
      <MapCamera focusLocation={focusLocation} focusRequest={1} />,
    );
    await view.rerender(
      <MapCamera
        focusLocation={focusLocation}
        focusRequest={1}
        location={location}
      />,
    );

    expect(screen.getByTestId("arow-map-camera")).toHaveProp(
      "center",
      [-3.25, -12.5],
    );
  }

  test(
    "keeps searched milestone focus when location becomes unavailable",
    keepsSearchedMilestoneFocusWhenLocationBecomesUnavailable,
  );

  /** Keeps searched milestone focus when location becomes unavailable. */
  async function keepsSearchedMilestoneFocusWhenLocationBecomesUnavailable(): Promise<void> {
    const focusLocation = { latitude: 45.74744, longitude: 4.85933 };
    const location = { latitude: 45.764, longitude: 4.8357 };
    const view = await render(
      <MapCamera
        focusLocation={focusLocation}
        focusRequest={0}
        location={location}
      />,
    );

    await view.rerender(
      <MapCamera
        focusLocation={focusLocation}
        focusRequest={1}
        location={location}
      />,
    );
    await view.rerender(
      <MapCamera focusLocation={focusLocation} focusRequest={1} />,
    );

    expect(screen.getByTestId("arow-map-camera")).toHaveProp(
      "center",
      [4.85933, 45.74744],
    );
  }

  test(
    "lets explicit recentering reclaim the target after milestone focus",
    letsExplicitRecenteringReclaimTargetAfterMilestoneFocus,
  );

  /** Lets explicit recentering reclaim the target after milestone focus. */
  async function letsExplicitRecenteringReclaimTargetAfterMilestoneFocus(): Promise<void> {
    const focusLocation = { latitude: 45.74744, longitude: 4.85933 };
    const location = { latitude: 47.2184, longitude: -1.5536 };
    const view = await render(
      <MapCamera
        focusLocation={focusLocation}
        focusRequest={0}
        location={location}
        recenterRequest={0}
      />,
    );

    await view.rerender(
      <MapCamera
        focusLocation={focusLocation}
        focusRequest={1}
        location={location}
        recenterRequest={0}
      />,
    );
    await view.rerender(
      <MapCamera
        focusLocation={focusLocation}
        focusRequest={1}
        location={location}
        recenterRequest={1}
      />,
    );

    expect(screen.getByTestId("arow-map-camera")).toHaveProp(
      "center",
      [-1.5536, 47.2184],
    );
    expect(mockEaseTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ center: [-1.5536, 47.2184] }),
    );
  }

  test(
    "does not recenter without a location or a changed request",
    doesNotRecenterWithoutLocationOrChangedRequest,
  );

  /** Does not recenter without a location or a changed request. */
  async function doesNotRecenterWithoutLocationOrChangedRequest(): Promise<void> {
    const view = await render(<MapCamera recenterRequest={0} />);

    await view.rerender(<MapCamera recenterRequest={1} />);
    await view.rerender(<MapCamera recenterRequest={1} />);

    expect(mockEaseTo).not.toHaveBeenCalled();
  }

  test(
    "disables camera transition duration when reduced motion is enabled",
    disablesCameraTransitionDurationWhenReducedMotionIsEnabled,
  );

  /** Disables camera transition duration when reduced motion is enabled. */
  async function disablesCameraTransitionDurationWhenReducedMotionIsEnabled(): Promise<void> {
    mockReduceMotion = true;
    const location = { latitude: 43.6047, longitude: 1.4442 };
    const view = await render(
      <MapCamera location={location} recenterRequest={0} />,
    );

    expect(screen.getByTestId("arow-map-camera")).toHaveProp("duration", 0);

    await view.rerender(<MapCamera location={location} recenterRequest={1} />);
    expect(mockEaseTo).toHaveBeenCalledWith(
      expect.objectContaining({ duration: 0 }),
    );
  }
}
