import { applyColorMode } from "./script";

const classListAdd = jest.fn();
const classListRemove = jest.fn();
const documentElement = {
  classList: {
    add: classListAdd,
    remove: classListRemove,
  },
  style: {
    colorScheme: "",
  },
};
let mockSystemDark = false;

describe("applyColorMode", registerApplyColorModeTests);

/** Exercise the theme bootstrap script against a controlled document and browser preference. */
function registerApplyColorModeTests(): void {
  beforeEach(prepareThemeDocument);

  /** Isolate the root document state and mocked system theme for each color-mode case. */
  function prepareThemeDocument(): void {
    classListAdd.mockReset();
    classListRemove.mockReset();
    documentElement.style.colorScheme = "";
    mockSystemDark = false;

    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { documentElement },
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        matchMedia: () => ({ matches: mockSystemDark }),
      },
    });
  }

  afterEach(restoreThemeGlobals);

  /** Remove the simulated document and matchMedia state before other cases use the browser fixture. */
  function restoreThemeGlobals(): void {
    jest.restoreAllMocks();
    Reflect.deleteProperty(globalThis, "document");
    Reflect.deleteProperty(globalThis, "window");
  }

  test.each([
    ["light", "light", "dark"],
    ["dark", "dark", "light"],
  ] as const)("applies explicit %s mode", appliesChosenTheme);

  /** An explicit theme preference must win over the operating system's preference. */ function appliesChosenTheme(
    mode: "light" | "dark",
    expectedMode: "light" | "dark",
    removedMode: "light" | "dark",
  ): void {
    applyColorMode(mode);

    expect(classListRemove).toHaveBeenCalledWith(removedMode);
    expect(classListAdd).toHaveBeenCalledWith(expectedMode);
    expect(documentElement.style.colorScheme).toBe(expectedMode);
  }

  test.each([
    { systemDark: false, expectedMode: "light", removedMode: "dark" },
    { systemDark: true, expectedMode: "dark", removedMode: "light" },
  ] as const)(
    "resolves system dark=$systemDark",
    /** System color mode must follow the browser without retaining the opposite class. */
    function followsSystemTheme({
      systemDark,
      expectedMode,
      removedMode,
    }: {
      readonly systemDark: boolean;
      readonly expectedMode: "light" | "dark";
      readonly removedMode: "light" | "dark";
    }): void {
      mockSystemDark = systemDark;

      applyColorMode("system");

      expect(classListRemove).toHaveBeenCalledWith(removedMode);
      expect(classListAdd).toHaveBeenCalledWith(expectedMode);
      expect(documentElement.style.colorScheme).toBe(expectedMode);
    },
  );

  test(
    "reports DOM failures without throwing",
    reportsDOMFailuresWithoutThrowing,
  );

  /** Reports DOM failures without throwing. */
  function reportsDOMFailuresWithoutThrowing(): void {
    const error = new Error("class list unavailable");
    classListAdd.mockImplementationOnce(failClassUpdate);
    const consoleError = jest.spyOn(console, "error").mockImplementation();

    expect(applyLightTheme).not.toThrow();
    expect(consoleError).toHaveBeenCalledWith(error);

    /** Model a browser exception while applying the mode class. */
    function failClassUpdate(): never {
      throw error;
    }

    /** Verify that a color-mode change remains safe when its DOM target is unavailable. */
    function applyLightTheme(): void {
      applyColorMode("light");
    }
  }
}
