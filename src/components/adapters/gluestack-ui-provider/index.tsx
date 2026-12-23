import type { ReactElement } from "react";
import { OverlayProvider } from "@gluestack-ui/core/overlay/creator";
import { ToastProvider } from "@gluestack-ui/core/toast/creator";
import { useEffect } from "react";
import { Appearance, type ViewProps, View } from "react-native";

import type { GluestackUIProviderProps as BaseGluestackUIProviderProps } from "./types";

export interface GluestackUIProviderProps extends BaseGluestackUIProviderProps {
  style?: ViewProps["style"];
}

export type { GluestackColorMode } from "./types";

/** Apply the app's color mode at the provider boundary before styled descendants render. */
export function GluestackUIProvider({
  children,
  mode = "system",
  style,
}: GluestackUIProviderProps): ReactElement {
  useEffect(
    /** Follow native appearance changes when the app has no explicit color override. */
    function applyColorMode(): void {
      Appearance.setColorScheme(mode === "system" ? "unspecified" : mode);
    },
    [mode],
  );

  return (
    <View className="flex-1" style={style}>
      <OverlayProvider>
        <ToastProvider>{children}</ToastProvider>
      </OverlayProvider>
    </View>
  );
}
