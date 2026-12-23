import React from "react";
import type { VariantProps } from "tailwind-variants";

import { cardStyle } from "./styles";

export type CardProps = React.ComponentPropsWithoutRef<"div"> &
  VariantProps<typeof cardStyle> & {
    className?: string;
    size?: "default" | "sm";
  };

const Card = React.forwardRef<HTMLDivElement, CardProps>(renderCard);

/** Preserve the shared card styling while forwarding a DOM ref on web. */
function renderCard(
  { className, size = "default", ...props }: CardProps,
  ref: React.ForwardedRef<HTMLDivElement>,
): React.ReactElement {
  return (
    <div className={cardStyle({ className, size })} ref={ref} {...props} />
  );
}

Card.displayName = "Card";

export default Card;
