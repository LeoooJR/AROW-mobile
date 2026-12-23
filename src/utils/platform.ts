import { Platform } from "react-native";

/** Gate Android platform behavior without treating other platforms as Android. */
export function isAndroidVersionAtLeast(minimumVersion: number): boolean {
  return (
    Platform.OS === "android" && Number(Platform.Version) >= minimumVersion
  );
}
