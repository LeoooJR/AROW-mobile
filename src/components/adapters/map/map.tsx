import {
  Map as MapLibreMap,
  type ViewStateChangeEvent,
  type MapRef,
} from "@maplibre/maplibre-react-native";
import { type ReactElement, useCallback, useRef, useState } from "react";
import {
  type NativeSyntheticEvent,
  StyleSheet,
  useColorScheme,
} from "react-native";

import MapCamera from "@/components/adapters/map/camera";
import { DEFAULT_MAP_LAYER_VISIBILITY } from "@/components/adapters/map/layer-visibility";
import type { MapProps } from "@/components/adapters/map/map-props";
import { DARK_MAP_STYLE } from "@/components/adapters/map/style-dark";
import { LIGHT_MAP_STYLE } from "@/components/adapters/map/style-light";
import MilestoneLayer from "@/components/adapters/map/milestone-layer";
import RailwayLinesSource from "@/components/adapters/map/railway-lines-source";
import UserLocationMarker from "@/components/adapters/map/user-location-marker";
import { useMapFeaturePress } from "./use-feature-press";
import { resolveColorTheme } from "@/utils/color-theme";

export type {
  MapLocation,
  MapProps,
} from "@/components/adapters/map/map-props";

const MAP_STYLES = { dark: DARK_MAP_STYLE, light: LIGHT_MAP_STYLE };

const styles = StyleSheet.create({
  map: {
    flex: 1,
  },
});

/** Present the railway map and translate map events for its feature owners. */
export default function Map({
  focusLocation,
  focusRequest,
  layerVisibility = DEFAULT_MAP_LAYER_VISIBILITY,
  location,
  milestoneData,
  onFeaturePress,
  onReady,
  onLoadError,
  onViewportChange,
  railwayData,
  recenterRequest,
  selectedFeature,
}: MapProps): ReactElement {
  const colorScheme = useColorScheme();
  const [bearing, setBearing] = useState(0);
  const styleLoaded = useRef(false);
  const map = useRef<MapRef | null>(null);
  const initialRenderState = useRef<"pending" | "reported" | "failed">(
    "pending",
  );
  const selectedSection =
    selectedFeature?.kind === "milestone"
      ? selectedFeature.id.sectionId
      : selectedFeature?.id;
  const selectedMilestone =
    selectedFeature?.kind === "milestone" ? selectedFeature : undefined;
  const { onPress: onMapPress, invalidate: invalidateFeaturePress } =
    useMapFeaturePress({
      map,
      ready: styleLoaded,
      visibility: layerVisibility,
      railwayAvailable: railwayData !== undefined,
      selectedFeature,
      milestoneData,
      railwayData,
      onFeaturePress,
    });

  const onRegionDidChange = useCallback(
    /** Publish the new viewport and retire feature hits projected against its predecessor. */
    function recordViewport({
      nativeEvent: { bearing, bounds, zoom },
    }: NativeSyntheticEvent<ViewStateChangeEvent>): void {
      invalidateFeaturePress();
      setBearing(bearing);
      onViewportChange?.({ bounds, zoom });
    },
    [onViewportChange, invalidateFeaturePress],
  );

  return (
    <MapLibreMap
      ref={map}
      accessibilityLabel="Carte ferroviaire interactive AROW"
      androidView="texture"
      mapStyle={MAP_STYLES[resolveColorTheme(colorScheme)]}
      onWillStartLoadingMap={invalidateStyle}
      onDidFinishLoadingStyle={markStyleAvailable}
      onPress={onMapPress}
      onRegionWillChange={invalidateFeaturePress}
      onRegionIsChanging={invalidateFeaturePress}
      onDidFinishRenderingMapFully={
        onReady === undefined ? undefined : reportReady
      }
      onDidFinishRenderingFrameFully={
        onReady === undefined ? undefined : reportReady
      }
      onDidFailLoadingMap={
        onLoadError === undefined ? undefined : reportLoadFailure
      }
      onRegionDidChange={onRegionDidChange}
      style={styles.map}
      testID="arow-map"
    >
      <MapCamera
        focusLocation={focusLocation}
        focusRequest={focusRequest}
        location={location}
        recenterRequest={recenterRequest}
      />
      <MilestoneLayer
        data={milestoneData}
        selectedMilestone={selectedMilestone}
        visible={layerVisibility.milestone}
      />
      {railwayData === undefined ? null : (
        <RailwayLinesSource
          data={railwayData}
          selectedSection={selectedSection}
          visible={layerVisibility.railway}
        />
      )}
      {location === undefined ? null : (
        <UserLocationMarker bearing={bearing} location={location} />
      )}
    </MapLibreMap>
  );

  /** Keep presses against an outgoing style from changing the current selection. */
  function invalidateStyle(): void {
    invalidateFeaturePress();
    styleLoaded.current = false;
  }

  /** Permit hit testing only after the next map style is available. */
  function markStyleAvailable(): void {
    styleLoaded.current = true;
  }

  /** Announce startup once the rendered style and both railway sources are ready. */
  function reportReady(): void {
    const awaitingFirstRender = initialRenderState.current === "pending";
    const railwaySourcesAvailable =
      railwayData !== undefined && milestoneData !== undefined;
    if (awaitingFirstRender && styleLoaded.current && railwaySourcesAvailable) {
      initialRenderState.current = "reported";
      onReady?.();
    }
  }

  /** Report one loading failure per map instance, including after a reported render. */
  function reportLoadFailure(): void {
    if (initialRenderState.current === "failed") return;

    initialRenderState.current = "failed";
    onLoadError?.();
  }
}
