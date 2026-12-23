import { useAssets } from "expo-asset";
import {
  type ReactElement,
  use,
  useCallback,
  useEffect,
  useState,
} from "react";
import { View, type LayoutChangeEvent } from "react-native";
import type { Milestone } from "@arow/contract/domain/milestone";

import Map from "@/components/adapters/map/map";
import LocationBar from "@/components/composites/location-bar";
import RailwayDetailsCard from "@/components/composites/map-feature-details-card/railway-details-card";
import MilestoneDetailsCard from "@/components/composites/map-feature-details-card/milestone-details-card";
import ToastMessage from "@/components/composites/toast-message";
import { useToast } from "@/components/adapters/toast";
import { useRailwayMilestoneBounds } from "@/features/use-railway-milestone-bounds";
import { useMilestoneNeighbours } from "@/features/use-milestone-neighbours";
import MapToolbar from "@/components/composites/map-toolbar";
import { AppStartupContext } from "@/contexts/app-startup-context";
import { useMapStartup } from "@/features/use-map-startup";
import { useMapLocation } from "@/features/use-map-location";
import { useMapSelection } from "@/features/use-map-selection";
import { useRailwayReference } from "@/features/use-railway-reference";
import railwayLinesAsset from "@/statics/lignes-par-type.geojson";
import { useVisibleMilestones } from "@/features/use-visible-milestones";
import type { MapViewport } from "@/types/map-viewport";

const DETAILS_CARD_GAP = 16;
const LOOKUP_TOAST_TOP_MARGIN = 80;
const lookupFailures = {
  boundary: {
    id: "railway-boundary-error",
    message: "Impossible de charger les repères de cette section.",
  },
  neighbour: {
    id: "milestone-neighbour-error",
    message: "Impossible de charger les repères voisins de ce point.",
  },
} as const;

type LookupFailure = (typeof lookupFailures)[keyof typeof lookupFailures];

/** Coordinate selected railway features, location controls, and the map camera in the main route. */
export default function Index(): ReactElement {
  const [locationBarHeight, setLocationBarHeight] = useState<number>();
  const [viewport, setViewport] = useState<MapViewport>();
  const onViewportChange = useCallback(
    /** Keep equivalent renderer events from restarting the debounced railway lookup. */
    function recordViewport(next: MapViewport): void {
      setViewport(keepUnchangedViewport);

      /** Retain the current snapshot while both zoom and bounds are unchanged. */
      function keepUnchangedViewport(
        current: MapViewport | undefined,
      ): MapViewport {
        const sameViewport =
          current !== undefined &&
          current.zoom === next.zoom &&
          current.bounds.every(matchesBound);
        return sameViewport ? current : next;
      }

      /** Compare matching axes in the ordered geographic bounds tuple. */
      function matchesBound(value: number, index: number): boolean {
        return value === next.bounds[index];
      }
    },
    [],
  );
  const onLocationBarLayout = useCallback(
    /** Keep feature details clear of the measured location controls. */
    function measureLocationControls(event: LayoutChangeEvent): void {
      setLocationBarHeight(event.nativeEvent.layout.height);
    },
    [],
  );
  const detailsBottomOffset =
    locationBarHeight === undefined
      ? undefined
      : locationBarHeight + DETAILS_CARD_GAP;
  const [railwayAssets, assetError] = useAssets([railwayLinesAsset]);
  const startup = use(AppStartupContext);
  const onMapReady = useMapStartup(startup);
  const onFailure = startup?.onFailure;
  useEffect(
    /** Route missing railway geometry to the existing startup retry path. */
    function reportMapAssetFailure(): void {
      if (assetError !== undefined) onFailure?.();
    },
    [assetError, onFailure],
  );
  const {
    milestoneSearch,
    findRailwayMilestoneBounds,
    findMilestoneNeighbours,
  } = useRailwayReference();
  const selection = useMapSelection();
  const { show, close } = useToast();
  const reportLookupFailure = useCallback(
    /** Keep lookup feedback visible over the map while allowing each toast to be dismissed. */
    function showLookupFailure({ id, message }: LookupFailure): void {
      show({
        id,
        placement: "top",
        containerStyle: { marginTop: LOOKUP_TOAST_TOP_MARGIN },
        render: renderLookupFailure,
      });

      /** Keep the failed lookup's message and dismiss action on the same toast. */
      function renderLookupFailure(): ReactElement {
        return (
          <ToastMessage
            severity="error"
            message={message}
            onDismiss={dismissLookupFailure}
          />
        );
      }

      /** Dismiss this lookup's error without closing other feedback. */
      function dismissLookupFailure(): void {
        close(id);
      }
    },
    [show, close],
  );
  const reportBoundaryFailure = useCallback(
    /** Explain when the endpoints of the selected railway section are unavailable. */
    function reportSectionBounds(): void {
      reportLookupFailure(lookupFailures.boundary);
    },
    [reportLookupFailure],
  );
  const reportNeighbourFailure = useCallback(
    /** Explain when the selected point has no navigable neighbour data. */
    function reportPointNeighbours(): void {
      reportLookupFailure(lookupFailures.neighbour);
    },
    [reportLookupFailure],
  );
  const milestoneNavigation = useMilestoneNeighbours(
    !selection.mapFocused && selection.selectedFeature?.kind === "milestone"
      ? selection.selectedFeature
      : undefined,
    findMilestoneNeighbours,
    selection.onMilestoneNavigate,
    reportNeighbourFailure,
  );
  const railwayBoundaries = useRailwayMilestoneBounds(
    selection.selectedFeature?.kind === "railway-section"
      ? selection.selectedFeature
      : undefined,
    findRailwayMilestoneBounds,
    selection.focusOnLocation,
    reportBoundaryFailure,
  );
  const location = useMapLocation(selection.selectedSimulationMilestone);
  const { canSelectSimulationTarget } = location;
  const { onMilestoneSelect } = selection;
  const onUsePoint = useCallback(
    /** Prepare a recorded point only when the simulator can accept another target. */
    function prepareSelectedPoint(milestone: Milestone): void {
      if (canSelectSimulationTarget) onMilestoneSelect(milestone);
    },
    [canSelectSimulationTarget, onMilestoneSelect],
  );
  const railwayData = railwayAssets?.[0]?.localUri ?? railwayAssets?.[0]?.uri;
  const milestoneData = useVisibleMilestones({
    viewport,
    visible: selection.layerVisibility.milestone,
  });
  const showOverlays = process.env.EXPO_OS !== "web" && !selection.mapFocused;

  return (
    <View className="flex-1 bg-surface">
      {process.env.EXPO_OS === "web" || railwayData !== undefined ? (
        <Map
          focusLocation={selection.focusLocation}
          focusRequest={selection.focusRequest}
          layerVisibility={selection.layerVisibility}
          location={location.currentLocation}
          milestoneData={milestoneData}
          onFeaturePress={selection.onFeaturePress}
          onViewportChange={onViewportChange}
          onReady={onMapReady}
          onLoadError={startup?.status === "loading" ? onFailure : undefined}
          railwayData={railwayData}
          recenterRequest={location.recenterRequest}
          selectedFeature={selection.selectedFeature}
        />
      ) : null}
      {process.env.EXPO_OS !== "web" ? (
        <MapToolbar
          mapFocused={selection.mapFocused}
          milestoneSearch={milestoneSearch}
          onMapFocusChange={selection.onMapFocusChange}
          canSelectSimulationTarget={canSelectSimulationTarget}
          onMilestoneSelect={onUsePoint}
          onVisibilityChange={selection.onVisibilityChange}
          visibility={selection.layerVisibility}
        />
      ) : null}
      {renderSelectedFeatureDetails()}
      {showOverlays ? (
        <LocationBar
          onLayout={onLocationBarLayout}
          onAction={location.onLocationAction}
          onCenter={location.onCenter}
          onSimulationPress={location.onSimulationPress}
          showSimulationAction={location.showSimulationAction}
          simulation={location.simulation}
          state={location.state}
        />
      ) : null}
    </View>
  );

  /** Keep selection details hidden in map-only mode and dispatch by railway feature type. */
  function renderSelectedFeatureDetails(): ReactElement | null {
    const feature = selection.selectedFeature;
    if (!showOverlays || feature === undefined) return null;
    if (feature.kind === "railway-section") {
      return (
        <RailwayDetailsCard
          bottomOffset={detailsBottomOffset}
          feature={feature}
          onClose={selection.closeSelection}
          showSimulationAction={location.showSimulationAction}
          {...railwayBoundaries}
        />
      );
    }
    return (
      <MilestoneDetailsCard
        onUsePoint={onUsePoint}
        usePointDisabled={!canSelectSimulationTarget}
        {...milestoneNavigation}
        bottomOffset={detailsBottomOffset}
        feature={feature}
        onClose={selection.closeSelection}
        showSimulationAction={location.showSimulationAction}
      />
    );
  }
}
