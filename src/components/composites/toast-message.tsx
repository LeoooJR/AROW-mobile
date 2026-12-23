import type { KeyboardEvent, ReactElement } from "react";
import { useControlFocus } from "@/hooks/ui/use-control-focus";
import {
  Platform,
  type PressableStateCallbackType,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";

import {
  Toast,
  ToastDescription,
  ToastTitle,
} from "@/components/adapters/toast";
import Button from "@/components/primitives/button";
import ToastIcon, {
  type ToastIconKind,
} from "@/components/primitives/icons/toast-icon";

export type ToastSeverity = Exclude<ToastIconKind, "close">;

export interface ToastMessageProps {
  readonly severity: ToastSeverity;
  readonly message: string;
  readonly onDismiss: () => void;
  readonly testID?: string;
}

const MAX_TOAST_WIDTH = 412;
const TOAST_HORIZONTAL_CLEARANCE = 32;

const labels = {
  info: "Information",
  success: "Succès",
  warning: "Avertissement",
  error: "Erreur",
} as const;

/** Show labelled feedback with dismissal and optional recovery affordances. */
export default function ToastMessage({
  severity,
  message,
  onDismiss,
  testID,
}: ToastMessageProps): ReactElement {
  const dark = useColorScheme() === "dark";
  const { width } = useWindowDimensions();
  const foreground = dark ? "#0A0A0A" : "#FFFFFF";
  const { focused, onFocus, onBlur } = useControlFocus();
  const keyboardProps =
    Platform.OS === "web" ? { onKeyDown: dismissOnEscape } : {};

  return (
    <Toast
      {...keyboardProps}
      action={severity}
      style={{
        alignSelf: "center",
        width: Math.min(
          MAX_TOAST_WIDTH,
          Math.max(0, width - TOAST_HORIZONTAL_CLEARANCE),
        ),
      }}
      testID={testID}
    >
      <View className="flex-row items-start gap-[10px]">
        <View aria-hidden className="mt-[2px] shrink-0">
          <ToastIcon
            kind={severity}
            color={severity === "success" ? "#3FA66E" : foreground}
          />
        </View>
        <View
          accessible
          accessibilityLiveRegion={
            severity === "error" ? "assertive" : "polite"
          }
          className="min-w-0 flex-1"
          role={severity === "error" ? "alert" : "status"}
        >
          <ToastTitle>{labels[severity]}</ToastTitle>
          <ToastDescription>{message}</ToastDescription>
        </View>
        <Button
          accessibilityLabel="Fermer le message"
          className="-my-[8px] -mr-[8px] h-[48px] w-[48px] shrink-0 rounded-[8px] bg-transparent active:bg-transparent"
          onBlur={onBlur}
          onFocus={onFocus}
          onPress={onDismiss}
          role="button"
        >
          {renderDismissFeedback}
        </Button>
      </View>
    </Toast>
  );

  /** Let the toast handle Escape locally without triggering other overlays. */
  function dismissOnEscape(event: KeyboardEvent<HTMLElement>): void {
    if (event.key !== "Escape") return;

    event.preventDefault();
    event.stopPropagation();
    onDismiss();
  }

  /** Expose the press and keyboard focus feedback on the toast dismiss control. */
  function renderDismissFeedback({
    pressed,
  }: PressableStateCallbackType): ReactElement {
    return (
      <>
        {pressed ? (
          <View
            pointerEvents="none"
            className="absolute inset-0 rounded-[8px] bg-white/[0.12] dark:bg-black/[0.12]"
          />
        ) : null}
        {focused ? (
          <View
            pointerEvents="none"
            className="absolute -inset-[4px] rounded-[12px] border-2 border-white dark:border-[#0A0A0A]"
          />
        ) : null}
        <View aria-hidden>
          <ToastIcon kind="close" color={foreground} />
        </View>
      </>
    );
  }
}
