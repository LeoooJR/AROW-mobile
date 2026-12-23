import { type ReactElement } from "react";
import { Text, useColorScheme, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type {
  MapLayerVisibility,
  MapLayerVisibilityChange,
} from "@/components/adapters/map/layer-visibility";
import NativeBottomSheet from "@/components/adapters/native-bottom-sheet";
import MapLayerRow from "@/components/composites/map-toolbar/map-layer-row";
import { MAP_TOOLBAR_PALETTES } from "@/components/composites/map-toolbar/map-toolbar-theme";
import type { SwitchValueChange } from "@/components/primitives/switch";
import { resolveColorTheme } from "@/utils/color-theme";

const MIN_SHEET_BOTTOM_INSET = 20;

interface MapLayersSheetProps {
  readonly isOpen: boolean;
  readonly onDismiss: () => void;
  readonly onVisibilityChange: (change: MapLayerVisibilityChange) => void;
  readonly visibility: MapLayerVisibility;
}

/** Let users change railway layer visibility from the map toolbar. */
export default function MapLayersSheet({
  isOpen,
  onDismiss,
  onVisibilityChange,
  visibility,
}: MapLayersSheetProps): ReactElement {
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const palette = MAP_TOOLBAR_PALETTES[resolveColorTheme(colorScheme)];

  return (
    <NativeBottomSheet
      backgroundColor={palette.sheet}
      isOpen={isOpen}
      onDismiss={onDismiss}
    >
      <View
        aria-label="Couches ferroviaires"
        aria-modal
        className="rounded-t-[14px] bg-canvas px-4 pt-2.5"
        role="dialog"
        style={{
          paddingBottom: Math.max(MIN_SHEET_BOTTOM_INSET, insets.bottom),
        }}
        testID="map-layers-sheet"
      >
        <View className="mb-2 h-1 w-9 self-center rounded-full bg-border-subtle" />
        <Text className="text-xl font-semibold leading-[25px] text-text-primary">
          Couches ferroviaires
        </Text>
        <MapLayerRow
          accessibilityNoun="les voies ferrées"
          checked={visibility.railway}
          label="Voies ferrées"
          onValueChange={changeRailwayVisibility}
          testID="railways-layer-switch"
        />
        <MapLayerRow
          accessibilityNoun="les points kilométriques"
          checked={visibility.milestone}
          label="Points kilométriques"
          onValueChange={changeMilestoneVisibility}
          testID="milestones-layer-switch"
        />
      </View>
    </NativeBottomSheet>
  );

  /** Route the track switch to the railway layer without changing milestone visibility. */
  function changeRailwayVisibility({
    checked: visible,
  }: SwitchValueChange): void {
    onVisibilityChange({ layer: "railway", visible });
  }

  /** Route the milestone switch to the point layer without changing track visibility. */
  function changeMilestoneVisibility({
    checked: visible,
  }: SwitchValueChange): void {
    onVisibilityChange({ layer: "milestone", visible });
  }
}
