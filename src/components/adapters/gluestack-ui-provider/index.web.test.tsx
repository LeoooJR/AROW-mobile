import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { GluestackUIProvider } from "./index.web";
import { applyColorMode } from "./script";

jest.mock(
  "./script",
  /** Give the web provider a stable bootstrap payload without evaluating the generated script. */
  function mockBootstrapScript(): Pick<
    typeof import("./script"),
    "applyColorMode"
  > {
    return {
      applyColorMode: jest.fn(),
    };
  },
);

jest.mock("@gluestack-ui/core/overlay/creator", () => {
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    OverlayProvider: ({ children }: React.PropsWithChildren) => (
      <MockView testID="overlay-provider">{children}</MockView>
    ),
  };
});

jest.mock("@gluestack-ui/core/toast/creator", () => {
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    ToastProvider: ({ children }: React.PropsWithChildren) => (
      <MockView testID="toast-provider">{children}</MockView>
    ),
  };
});

const addEventListener = jest.fn();
const removeEventListener = jest.fn();

describe("GluestackUIProvider web", registerGluestackUIProviderWebTests);

/** Exercise subscription and theme changes through the browser provider boundary. */
function registerGluestackUIProviderWebTests(): void {
  beforeEach(prepareSystemColorPreference);

  /** Provide a deterministic browser media query and track its subscriptions independently in each case. */
  function prepareSystemColorPreference(): void {
    jest.mocked(applyColorMode).mockReset();
    addEventListener.mockReset();
    removeEventListener.mockReset();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        matchMedia: () => ({
          addEventListener,
          matches: false,
          removeEventListener,
        }),
      },
    });
  }

  afterEach(removeBrowserFixture);

  /** Keep the simulated window from leaking into other Jest fixtures. */
  function removeBrowserFixture(): void {
    Reflect.deleteProperty(globalThis, "window");
  }

  test(
    "applies an explicit mode and renders provider content",
    appliesExplicitModeAndRendersProviderContent,
  );

  /** Applies an explicit mode and renders provider content. */
  async function appliesExplicitModeAndRendersProviderContent(): Promise<void> {
    await render(
      <GluestackUIProvider mode="dark">
        <Text>Web railway content</Text>
      </GluestackUIProvider>,
    );

    expect(applyColorMode).toHaveBeenCalledWith("dark");
    expect(screen.getByTestId("overlay-provider")).toBeOnTheScreen();
    expect(screen.getByTestId("toast-provider")).toBeOnTheScreen();
    expect(screen.getByText("Web railway content")).toBeOnTheScreen();
    expect(addEventListener).not.toHaveBeenCalled();
  }

  test(
    "tracks system preference changes and removes its listener",
    tracksSystemPreferenceChangesAndRemovesItsListener,
  );

  /** Tracks system preference changes and removes its listener. */
  async function tracksSystemPreferenceChangesAndRemovesItsListener(): Promise<void> {
    const view = await render(
      <GluestackUIProvider>
        <Text>Content</Text>
      </GluestackUIProvider>,
    );
    const listener = addEventListener.mock.calls[0]?.[1] as
      ((event: { matches: boolean }) => void) | undefined;

    expect(addEventListener).toHaveBeenCalledWith(
      "change",
      expect.any(Function),
    );
    expect(listener).toBeDefined();

    listener?.({ matches: true });
    listener?.({ matches: false });
    expect(applyColorMode).toHaveBeenNthCalledWith(1, "dark");
    expect(applyColorMode).toHaveBeenNthCalledWith(2, "light");

    await view.unmount();
    expect(removeEventListener).toHaveBeenCalledWith("change", listener);
  }

  test(
    "switches from system tracking to an explicit mode",
    switchesFromSystemTrackingToExplicitMode,
  );

  /** Switches from system tracking to an explicit mode. */
  async function switchesFromSystemTrackingToExplicitMode(): Promise<void> {
    const view = await render(
      <GluestackUIProvider>
        <Text>Content</Text>
      </GluestackUIProvider>,
    );
    const listener = addEventListener.mock.calls[0]?.[1];

    await view.rerender(
      <GluestackUIProvider mode="light">
        <Text>Content</Text>
      </GluestackUIProvider>,
    );

    expect(removeEventListener).toHaveBeenCalledWith("change", listener);
    expect(applyColorMode).toHaveBeenCalledWith("light");
  }
}
