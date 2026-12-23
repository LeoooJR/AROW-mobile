"use client";

import React from "react";
import { Pressable } from "react-native";
import type { VariantProps } from "tailwind-variants";

import { buttonStyles } from "@/components/primitives/button/styles";

type ButtonVariants = VariantProps<typeof buttonStyles>;

export type ButtonProps = React.ComponentPropsWithoutRef<typeof Pressable> &
  ButtonVariants & {
    readonly className?: string;
  };

const Button = React.forwardRef<
  React.ComponentRef<typeof Pressable>,
  ButtonProps
>(renderButton);

/** Make application button variants available without losing native Pressable behavior. */
function renderButton(
  { className, size, variant, ...props }: ButtonProps,
  ref: React.ForwardedRef<React.ComponentRef<typeof Pressable>>,
): React.ReactElement {
  return (
    <Pressable
      className={buttonStyles({ className, size, variant })}
      ref={ref}
      {...props}
    />
  );
}

Button.displayName = "Button";

export default Button;
