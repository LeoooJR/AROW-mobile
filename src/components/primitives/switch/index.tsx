"use client";

import React from "react";
import { Pressable, View } from "react-native";

const CHECKED_THUMB_OFFSET = 20;
const UNCHECKED_THUMB_OFFSET = 3;

export interface SwitchValueChange {
  readonly checked: boolean;
}

export interface SwitchProps extends Omit<
  React.ComponentPropsWithoutRef<typeof Pressable>,
  "aria-checked" | "children" | "onPress" | "role"
> {
  readonly accessibilityLabel: string;
  readonly checked: boolean;
  readonly className?: string;
  readonly onValueChange: (change: SwitchValueChange) => void;
}

const Switch = React.forwardRef<
  React.ComponentRef<typeof Pressable>,
  SwitchProps
>(renderSwitch);

/** Ask the parent to change the value while the rendered switch remains controlled. */
function renderSwitch(
  {
    accessibilityLabel,
    checked,
    className,
    disabled = false,
    onValueChange,
    ...props
  }: SwitchProps,
  ref: React.ForwardedRef<React.ComponentRef<typeof Pressable>>,
): React.ReactElement {
  const isDisabled = disabled === true;
  const thumbOffset = checked ? CHECKED_THUMB_OFFSET : UNCHECKED_THUMB_OFFSET;

  return (
    <Pressable
      aria-checked={checked}
      aria-disabled={isDisabled}
      aria-label={accessibilityLabel}
      className={`will-change-pressable size-12 items-center justify-center rounded-lg bg-transparent active:bg-surface-muted ${className ?? ""}`}
      disabled={isDisabled}
      onPress={requestInverseValue}
      ref={ref}
      role="switch"
      {...props}
    >
      <View
        className={`h-7 w-12 justify-center rounded-full border ${checked ? "border-text-primary bg-success" : "border-border-subtle bg-surface-muted"}`}
      >
        <View
          className="size-5 rounded-full border border-text-primary bg-canvas"
          style={{ transform: [{ translateX: thumbOffset }] }}
        />
      </View>
    </Pressable>
  );

  /** Derive the requested value from the last state supplied by the parent. */
  function requestInverseValue(): void {
    onValueChange({ checked: !checked });
  }
}

Switch.displayName = "Switch";

export default Switch;
