import { useCallback, useEffect, useState } from "react";
import { BackHandler } from "react-native";

import {
  DEFAULT_MAP_LAYER_VISIBILITY,
  type MapLayerVisibility,
  type MapLayerVisibilityChange,
  type ToggleableMapLayer,
} from "@/components/adapters/map/layer-visibility";
import type { MapFeature } from "@/types/map-feature";
import type { Milestone } from "@arow/contract/domain/milestone";
import type { GeographicCoordinates } from "@arow/contract/coordinates";

type FeatureSelection =
  | { readonly feature: MapFeature; readonly purpose: "browse" }
  | { readonly feature: Milestone; readonly purpose: "simulation-target" };

/** Identify which visibility setting governs a selected railway feature. */
function layerForFeature(feature: MapFeature): ToggleableMapLayer {
  return feature.kind === "railway-section" ? "railway" : "milestone";
}

export interface MapFocusChange {
  readonly focused: boolean;
}

export interface MapSelectionModel {
  readonly closeSelection: () => void;
  readonly layerVisibility: MapLayerVisibility;
  readonly mapFocused: boolean;
  readonly focusRequest: number;
  readonly focusLocation?: GeographicCoordinates;
  readonly focusOnLocation: (location: GeographicCoordinates) => void;
  readonly onFeaturePress: (feature: MapFeature) => void;
  readonly onMapFocusChange: (change: MapFocusChange) => void;
  readonly onMilestoneSelect: (milestone: Milestone) => void;
  readonly onMilestoneNavigate: (milestone: Milestone) => void;
  readonly onVisibilityChange: (change: MapLayerVisibilityChange) => void;
  readonly selectedFeature?: MapFeature;
  readonly selectedSimulationMilestone?: Milestone;
}

/** Coordinate map focus and selection with the visibility of railway layers. */
export function useMapSelection(): MapSelectionModel {
  const [selection, setSelection] = useState<FeatureSelection>();
  const [layerVisibility, setLayerVisibility] = useState<MapLayerVisibility>(
    DEFAULT_MAP_LAYER_VISIBILITY,
  );
  const [mapFocused, setMapFocused] = useState(false);
  const onMapFocusChange = useCallback(
    /** Apply an explicit focus request from the toolbar without changing the map selection. */
    function changeMapFocus({ focused }: MapFocusChange): void {
      setMapFocused(focused);
    },
    [],
  );
  const [focusRequest, setFocusRequest] = useState(0);
  const [focusLocation, setFocusLocation] = useState<GeographicCoordinates>();
  const focusOnLocation = useCallback(
    /** Issue a new focus request for the supplied railway coordinates. */
    function requestCameraFocus(coordinates: GeographicCoordinates): void {
      setFocusLocation(coordinates);
      setFocusRequest(nextFocusRequest);

      /** Distinguish repeated requests at the same map point. */
      function nextFocusRequest(current: number): number {
        return current + 1;
      }
    },
    [],
  );

  const onFeaturePress = useCallback(
    /** Direct map selection exits map-only mode and keeps the selected feature in browse mode. */
    function browsePressedFeature(feature: MapFeature): void {
      setMapFocused(false);
      setSelection({ feature, purpose: "browse" });
    },
    [],
  );
  const onMilestoneSelect = useCallback(
    /** Show and center the recorded milestone being prepared for simulation. */
    function prepareMilestoneTarget(milestone: Milestone): void {
      setLayerVisibility(revealMilestoneLayer);
      setSelection({ feature: milestone, purpose: "simulation-target" });
      focusOnLocation(milestone.coordinates);

      /** Reveal the target without changing the existing railway track visibility. */
      function revealMilestoneLayer(
        current: MapLayerVisibility,
      ): MapLayerVisibility {
        return { ...current, milestone: true };
      }
    },
    [focusOnLocation],
  );
  const onVisibilityChange = useCallback(
    /** Clear the selected feature when its layer stops being visible. */
    function changeLayerVisibility({
      layer,
      visible,
    }: MapLayerVisibilityChange): void {
      setLayerVisibility(updateVisibility);
      if (!visible) setSelection(deselectHiddenFeature);

      /** Preserve visibility for every layer except the one the user changed. */
      function updateVisibility(
        current: MapLayerVisibility,
      ): MapLayerVisibility {
        return { ...current, [layer]: visible };
      }

      /** Keep selections belonging to layers other than the one the user hid. */
      function deselectHiddenFeature(
        current: FeatureSelection | undefined,
      ): FeatureSelection | undefined {
        return current !== undefined &&
          layerForFeature(current.feature) === layer
          ? undefined
          : current;
      }
    },
    [],
  );
  const onMilestoneNavigate = useCallback(
    /** Move to an adjacent milestone without implicitly preparing another simulation. */
    function browseAdjacentMilestone(milestone: Milestone): void {
      setSelection({ feature: milestone, purpose: "browse" });
      focusOnLocation(milestone.coordinates);
    },
    [focusOnLocation],
  );
  const closeSelection = useCallback(
    /** Dismiss the selected feature without resetting the camera target. */
    function dismissFeatureSelection(): void {
      setSelection(undefined);
    },
    [],
  );

  useEffect(
    /** Intercept Android Back only while map-only mode hides the toolbar controls. */
    function observeMapOnlyBackPress(): (() => void) | undefined {
      if (!mapFocused) return;
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        exitMapOnlyMode,
      );
      return stopInterceptingBack;

      /** Consume this Back press after restoring the route overlays. */
      function exitMapOnlyMode(): true {
        setMapFocused(false);
        return true;
      }

      /** Let normal navigation resume after leaving map-only mode. */
      function stopInterceptingBack(): void {
        subscription.remove();
      }
    },
    [mapFocused],
  );

  return {
    closeSelection,
    layerVisibility,
    mapFocused,
    focusRequest,
    focusLocation,
    focusOnLocation,
    onFeaturePress,
    onMapFocusChange,
    onMilestoneSelect,
    onMilestoneNavigate,
    onVisibilityChange,
    selectedFeature: selection?.feature,
    selectedSimulationMilestone:
      selection?.purpose === "simulation-target"
        ? selection.feature
        : undefined,
  };
}
