import type { ColorSchemeName } from "react-native";
import { resolveColorTheme } from "@/utils/color-theme";

export interface SimulationActionPalette {
  readonly foreground: string;
  readonly pressedForeground: string;
}

export const SIMULATION_ACTION_PALETTES = {
  dark: {
    foreground: "#FAF9F6",
    pressedForeground: "#10100F",
  },
  light: {
    foreground: "#0A0A0A",
    pressedForeground: "#FFFFFF",
  },
} as const satisfies Record<"dark" | "light", SimulationActionPalette>;

/** Keep the simulation action readable in each supported color mode. */
export function simulationActionPalette(
  colorScheme: ColorSchemeName,
): SimulationActionPalette {
  return SIMULATION_ACTION_PALETTES[resolveColorTheme(colorScheme)];
}
