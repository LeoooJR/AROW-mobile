import type { AppStateStatus } from "react-native";

/** Recognize foreground activity consistently across lifecycle observers. */
export function isAppActive(state: AppStateStatus | null): boolean {
  return state === "active";
}
