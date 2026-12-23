import { Marker } from "@maplibre/maplibre-react-native";
import { type ReactElement } from "react";
import { StyleSheet, useColorScheme, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { MAP_LAYER_IDS } from "@/components/adapters/map/layer-ids";
import type { GeographicCoordinatesWithHeading } from "@arow/contract/coordinates";
import { normalizeDegrees } from "@arow/contract/geography/angle";
import { resolveColorTheme } from "@/utils/color-theme";

export interface UserLocationMarkerProps {
  readonly bearing: number;
  readonly location: GeographicCoordinatesWithHeading;
}

interface MarkerColors {
  readonly accent: string;
  readonly foreground: string;
}

const MARKER_COLORS = {
  dark: {
    accent: "#FF6A00",
    foreground: "#FFFFFF",
  },
  light: {
    accent: "#FF6A00",
    foreground: "#0A0A0A",
  },
} as const satisfies Record<"dark" | "light", MarkerColors>;

const styles = StyleSheet.create({
  mapOverlay: {
    zIndex: 1,
  },
  marker: {
    alignItems: "center",
    height: 50,
    justifyContent: "center",
    width: 50,
  },
});

/** Show the location and heading relative to the map bearing. */
export default function UserLocationMarker({
  bearing,
  location,
}: UserLocationMarkerProps): ReactElement {
  const colorScheme = useColorScheme();
  const colors = MARKER_COLORS[resolveColorTheme(colorScheme)];
  const heading = location.heading ?? 0;
  const rotation = normalizeDegrees(heading - bearing);

  return (
    <Marker
      anchor="center"
      id={MAP_LAYER_IDS.userLocation}
      lngLat={[location.longitude, location.latitude]}
      style={styles.mapOverlay}
    >
      <View
        accessible
        accessibilityLabel="Position actuelle"
        pointerEvents="none"
        style={styles.marker}
        testID={MAP_LAYER_IDS.userLocation}
      >
        <Svg
          height={50}
          style={{ transform: [{ rotate: `${rotation}deg` }] }}
          viewBox="-25 -25 50 50"
          width={50}
        >
          <Circle fill={colors.accent} opacity={0.14} r={25} />
          <Circle
            fill={colors.accent}
            r={13}
            stroke={colors.foreground}
            strokeWidth={2}
          />
          <Path d="M0 -7 L5 6 L0 3 L-5 6 Z" fill={colors.foreground} />
        </Svg>
      </View>
    </Marker>
  );
}
