import { useState, type ReactElement, type ReactNode } from "react";
import { useColorScheme, useWindowDimensions, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SIMULATION_ACTION_OCCUPIED_HEIGHT } from "@/components/composites/location-bar/simulation-action";
import MapFeatureDetailsHeader from "@/components/composites/map-feature-details-card/map-feature-details-header";
import { MAP_FEATURE_DETAILS_PALETTES } from "@/components/composites/map-feature-details-card/map-feature-details-theme";
import Card from "@/components/primitives/card";
import { resolveColorTheme } from "@/utils/color-theme";

const DEFAULT_DETAILS_OFFSET = 86;
const MIN_DETAILS_BOTTOM_INSET = 10;
const DETAILS_VERTICAL_CLEARANCE = 96;
const MIN_DETAILS_HEIGHT = 96;

export interface MapFeatureDetailsFrameProps {
  readonly footer?: ReactNode;
  readonly bottomOffset?: number;
  readonly children: ReactNode;
  readonly eyebrow: string;
  readonly title: string;
  readonly onClose: () => void;
  readonly showSimulationAction?: boolean;
}

/** Give selected-feature cards a shared expandable, dismissible surface. */
export default function MapFeatureDetailsFrame({
  footer,
  bottomOffset,
  children,
  eyebrow,
  title,
  onClose,
  showSimulationAction = false,
}: MapFeatureDetailsFrameProps): ReactElement {
  const [details, setDetails] = useState<"expanded" | "collapsed">("expanded");
  const expanded = details === "expanded";
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const palette = MAP_FEATURE_DETAILS_PALETTES[resolveColorTheme(colorScheme)];
  const { height } = useWindowDimensions();
  const bottom =
    bottomOffset ??
    DEFAULT_DETAILS_OFFSET +
      Math.max(MIN_DETAILS_BOTTOM_INSET, insets.bottom) +
      (showSimulationAction ? SIMULATION_ACTION_OCCUPIED_HEIGHT : 0);

  return (
    <Card
      accessibilityLiveRegion="polite"
      className="absolute inset-x-[16px] z-10 gap-0 rounded-[8px] border-border-subtle bg-surface-elevated px-[14px] pb-[12px] pt-[14px] shadow-none dark:border-[#4D4D4D] dark:bg-[#0A0A0A]"
      size="sm"
      style={{
        borderCurve: "continuous",
        bottom,
        maxHeight: Math.max(
          MIN_DETAILS_HEIGHT,
          height - bottom - insets.top - DETAILS_VERTICAL_CLEARANCE,
        ),
        boxShadow: palette.shadow,
      }}
      testID="map-feature-details-card"
    >
      <MapFeatureDetailsHeader
        expanded={expanded}
        onToggle={toggleDetails}
        eyebrow={eyebrow}
        iconColor={palette.icon}
        onClose={onClose}
        title={title}
      />
      {expanded ? (
        <ScrollView
          className="grow-0 shrink"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : null}
      {footer}
    </Card>
  );

  /** Collapse the metadata while retaining the selected feature's header and actions. */
  function toggleDetails(): void {
    setDetails(invertExpansion);

    /** Apply each press to the most recently queued expansion state. */
    function invertExpansion(current: typeof details): typeof details {
      return current === "expanded" ? "collapsed" : "expanded";
    }
  }
}
