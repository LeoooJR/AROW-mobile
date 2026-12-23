import type { GluestackColorMode } from "./types";

/** Set the root theme before the page renders with the wrong color scheme. */
export function applyColorMode(mode: GluestackColorMode): void {
  const documentElement = document.documentElement;

  try {
    let resolvedMode = mode;
    if (mode === "system") {
      resolvedMode = window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }

    documentElement.classList.remove(
      resolvedMode === "light" ? "dark" : "light",
    );
    documentElement.classList.add(resolvedMode);
    documentElement.style.colorScheme = resolvedMode;
  } catch (error) {
    console.error(error);
  }
}
