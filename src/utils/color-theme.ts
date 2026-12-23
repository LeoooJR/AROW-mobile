/** Map platform color preference to the app's light or dark palette. */
export function resolveColorTheme(
  colorScheme: "dark" | "light" | "unspecified" | null | undefined,
): "dark" | "light" {
  return colorScheme === "dark" ? "dark" : "light";
}
