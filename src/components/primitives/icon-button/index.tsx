"use client";

import React from "react";
import { Pressable } from "react-native";

import Button, { type ButtonProps } from "@/components/primitives/button";

export interface IconButtonProps extends Omit<ButtonProps, "size"> {
  readonly size?: "control" | "toolbar";
}

const IconButton = React.forwardRef<
  React.ComponentRef<typeof Pressable>,
  IconButtonProps
>(renderIconButton);

/** Keep icon-only controls aligned with the application's two button footprints. */
function renderIconButton(
  { className, size = "control", ...props }: IconButtonProps,
  ref: React.ForwardedRef<React.ComponentRef<typeof Pressable>>,
): React.ReactElement {
  return (
    <Button
      className={`${size === "toolbar" ? "w-14" : "w-12"} ${className ?? ""}`}
      ref={ref}
      size={size}
      {...props}
    />
  );
}

IconButton.displayName = "IconButton";

export default IconButton;
