import { type ReactElement } from "react";
import {
  useColorScheme,
  useWindowDimensions,
  type ViewStyle,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import MapFocusButton from "@/components/composites/map-toolbar/map-focus-button";
import MapLayersButton from "@/components/composites/map-toolbar/map-layers-button";
import { MAP_TOOLBAR_PALETTES } from "@/components/composites/map-toolbar/map-toolbar-theme";
import PointSearchButton from "@/components/composites/map-toolbar/point-search-button";
import type { MapFocusChange } from "@/features/use-map-selection";
import { resolveColorTheme } from "@/utils/color-theme";

const COMPACT_TOOLBAR_MAX_WIDTH = 380;
const MIN_TOOLBAR_TOP_INSET = 16;

interface MapToolbarActionsProps {
  readonly layersOpen: boolean;
  readonly mapFocused: boolean;
  readonly onMapFocusChange: (change: MapFocusChange) => void;
  readonly onOpenLayers: () => void;
  readonly onOpenPointSearch: () => void;
  readonly pointSearchOpen: boolean;
}

/** Keep map focus available even when search and layer controls are hidden. */
export default function MapToolbarActions({
  layersOpen,
  mapFocused,
  onMapFocusChange,
  onOpenLayers,
  onOpenPointSearch,
  pointSearchOpen,
}: MapToolbarActionsProps): ReactElement {
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const palette = MAP_TOOLBAR_PALETTES[resolveColorTheme(colorScheme)];
  const compact = width <= COMPACT_TOOLBAR_MAX_WIDTH;
  const focusLayout = compact ? "right-3 w-14" : "right-4 w-14";
  const fullLayout = compact ? "inset-x-3 gap-2" : "inset-x-4 gap-2.5";
  const layout = mapFocused ? focusLayout : fullLayout;
  const buttonStyle = {
    borderCurve: "continuous",
    boxShadow: `0 4px 12px ${palette.shadow}`,
  } satisfies ViewStyle;

  /** Invert focus when the user presses the toolbar’s focus control. */
  function toggleMapFocus(): void {
    onMapFocusChange({ focused: !mapFocused });
  }

  return (
    <View
      aria-label="Recherche cartographique"
      className={`absolute z-20 flex-row items-start ${layout}`}
      pointerEvents="box-none"
      style={{ top: Math.max(MIN_TOOLBAR_TOP_INSET, insets.top) }}
      testID="map-toolbar"
    >
      {!mapFocused ? (
        <>
          <PointSearchButton
            buttonStyle={buttonStyle}
            compact={compact}
            expanded={pointSearchOpen}
            iconColor={palette.icon}
            onPress={onOpenPointSearch}
          />
          <MapLayersButton
            buttonStyle={buttonStyle}
            expanded={layersOpen}
            iconColor={palette.icon}
            onPress={onOpenLayers}
          />
        </>
      ) : null}
      <MapFocusButton
        buttonStyle={buttonStyle}
        focused={mapFocused}
        iconColor={palette.icon}
        onPress={toggleMapFocus}
      />
    </View>
  );
}
