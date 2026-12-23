import { Image, type ImageProps } from "expo-image";
import type { ReactElement } from "react";
import { useControlFocus } from "@/hooks/ui/use-control-focus";
import {
  type PressableStateCallbackType,
  ScrollView,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Button from "@/components/primitives/button";

const MIN_STARTUP_HEIGHT = 560;
const FAILED_ARTWORK_SIZE = 160;
const LOADING_ARTWORK_SIZE = 200;
const MIN_FAILED_ARTWORK_OFFSET = 160;
const MIN_RECOVERY_SPACE = 400;
const MIN_RECOVERY_BOTTOM_INSET = 24;

export interface StartupScreenProps {
  readonly failed: boolean;
  readonly onLayout: () => void;
  readonly onRetry: () => void;
  readonly showProgress?: boolean;
  readonly onArtworkReady?: () => void;
}

/** Cover map startup and offer retry when the initial load fails. */
export default function StartupScreen({
  failed,
  onLayout,
  onRetry,
  showProgress = true,
  onArtworkReady,
}: StartupScreenProps): ReactElement {
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const { height } = useWindowDimensions();
  const {
    focused: retryFocused,
    onFocus: focusRetry,
    onBlur: blurRetry,
  } = useControlFocus();
  const screenHeight = Math.max(MIN_STARTUP_HEIGHT, height);
  const artworkOffset = Math.max(
    MIN_FAILED_ARTWORK_OFFSET,
    Math.min(
      (screenHeight - FAILED_ARTWORK_SIZE) / 2,
      screenHeight - MIN_RECOVERY_SPACE,
    ),
  );
  const artworkSize = failed ? FAILED_ARTWORK_SIZE : LOADING_ARTWORK_SIZE;
  const artwork = startupArtwork({ dark: colorScheme === "dark", failed });
  const showLoadingMessage = !failed && showProgress;

  return (
    <View
      className="absolute inset-0 bg-white dark:bg-[#0A0A0A]"
      onLayout={onLayout}
      testID="startup-screen"
      accessibilityViewIsModal
    >
      <ScrollView
        contentContainerClassName={
          failed
            ? "min-h-[560px] grow items-center"
            : "grow items-center justify-center px-6 py-12"
        }
      >
        {failed ? (
          <View className="shrink-0" style={{ height: artworkOffset }} />
        ) : null}
        <Image
          accessible={false}
          contentFit="contain"
          onLoad={onArtworkReady}
          testID="startup-artwork"
          source={artwork}
          className={failed ? "rounded-[8px]" : undefined}
          style={{ width: artworkSize, height: artworkSize }}
        />
        {failed ? (
          <View
            className="w-full max-w-[360px] shrink-0 items-center px-[24px] pt-[24px]"
            style={{
              minHeight: screenHeight - artworkOffset - FAILED_ARTWORK_SIZE,
              paddingBottom: Math.max(MIN_RECOVERY_BOTTOM_INSET, insets.bottom),
            }}
          >
            <Text
              role="alert"
              className="text-center text-[22px] font-semibold leading-[29px] tracking-[-0.55px] text-[#0A0A0A] dark:text-white"
            >
              Chargement impossible
            </Text>
            <Text className="mb-[24px] mt-[12px] text-center text-[15px] leading-[24px] text-[#0A0A0A] dark:text-white">
              {
                "La carte n’a pas pu être chargée.\nVérifiez votre connexion, puis réessayez."
              }
            </Text>
            <Button
              role="button"
              accessibilityLabel="Réessayer"
              accessibilityHint="Relance le chargement de l’application."
              className="min-h-[52px] w-full rounded-[8px] border border-[#FF6A00] bg-[#FF6A00] px-[20px] py-[12px] active:bg-[#FF6A00]"
              onPress={onRetry}
              onFocus={focusRetry}
              onBlur={blurRetry}
            >
              {renderRetryFeedback}
            </Button>
          </View>
        ) : null}
        {showLoadingMessage ? (
          <Text role="status" className="mt-6 text-sm text-text-muted">
            Chargement de la carte…
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );

  /** Distinguish pressing Retry from navigating to it with a keyboard. */
  function renderRetryFeedback({
    pressed,
  }: PressableStateCallbackType): ReactElement {
    return (
      <>
        {retryFocused ? (
          <View
            pointerEvents="none"
            className="absolute -inset-[8px] rounded-[14px] border-[3px] border-[#0A0A0A] dark:border-white"
          />
        ) : null}
        {pressed ? (
          <View
            pointerEvents="none"
            className="absolute inset-0 rounded-[8px] border-2 border-[#0A0A0A]"
          />
        ) : null}
        <Text className="text-[15px] font-semibold tracking-[-0.075px] text-[#0A0A0A]">
          Réessayer
        </Text>
      </>
    );
  }
}

/** Use dark artwork in dark mode and distinguish the light error and loading screens. */
function startupArtwork({
  dark,
  failed,
}: {
  readonly dark: boolean;
  readonly failed: boolean;
}): ImageProps["source"] {
  if (dark) return require("@/assets/images/app-icon-dark.png");
  return failed
    ? require("@/assets/images/android-icon.png")
    : require("@/assets/images/splash-mark.png");
}
