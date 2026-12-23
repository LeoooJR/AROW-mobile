import { resolveColorTheme } from "./color-theme";

test.each([
  ["dark", "dark"],
  ["light", "light"],
  ["unspecified", "light"],
  [null, "light"],
  [undefined, "light"],
] as const)(
  "resolves color scheme %s to %s",
  resolvesThemeFromPlatformPreference,
);

/** Palette lookup needs a stable color mode even when the platform has no preference. */ function resolvesThemeFromPlatformPreference(
  scheme: "light" | "dark" | "unspecified" | null | undefined,
  expected: "light" | "dark",
): void {
  expect(resolveColorTheme(scheme)).toBe(expected);
}
