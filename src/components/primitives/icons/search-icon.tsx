import { type ReactElement } from "react";
import Svg, { Circle, Path } from "react-native-svg";

import type { IconProps } from "@/components/primitives/icons/icon-props";

export type SearchIconProps = IconProps;

/** Identify the point-search action with the application's search glyph. */
export default function SearchIcon({ color }: SearchIconProps): ReactElement {
  return (
    <Svg height={22} viewBox="0 0 24 24" width={22}>
      <Circle
        cx={11}
        cy={11}
        fill="none"
        r={6}
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="M16 16l4 4"
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeWidth={2}
      />
    </Svg>
  );
}
