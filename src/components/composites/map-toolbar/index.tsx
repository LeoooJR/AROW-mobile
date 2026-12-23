import { type ReactElement, useState } from "react";

import type {
  MapLayerVisibility,
  MapLayerVisibilityChange,
} from "@/components/adapters/map/layer-visibility";
import MapLayersSheet from "@/components/composites/map-toolbar/map-layers-sheet";
import MapToolbarActions from "@/components/composites/map-toolbar/map-toolbar-actions";
import PointSearchSheet from "@/components/composites/map-toolbar/point-search-sheet";
import type { Milestone } from "@arow/contract/domain/milestone";
import type { MapFocusChange } from "@/features/use-map-selection";
import type { MilestoneSearchModel } from "@/features/railway-reference/search/contracts";

export interface MapToolbarProps {
  readonly mapFocused: boolean;
  readonly milestoneSearch: MilestoneSearchModel;
  readonly onMapFocusChange: (change: MapFocusChange) => void;
  readonly canSelectSimulationTarget: boolean;
  readonly onMilestoneSelect: (milestone: Milestone) => void;
  readonly onVisibilityChange: (change: MapLayerVisibilityChange) => void;
  readonly visibility: MapLayerVisibility;
}

/** Coordinate layer and point-search sheets with the map's focus mode. */
export default function MapToolbar({
  mapFocused,
  milestoneSearch,
  onMapFocusChange,
  canSelectSimulationTarget,
  onMilestoneSelect,
  onVisibilityChange,
  visibility,
}: MapToolbarProps): ReactElement {
  const [openSheet, setOpenSheet] = useState<"layers" | "pointSearch">();

  return (
    <>
      <MapToolbarActions
        layersOpen={openSheet === "layers"}
        mapFocused={mapFocused}
        onMapFocusChange={applyToolbarFocusChange}
        onOpenLayers={openLayers}
        onOpenPointSearch={openPointSearch}
        pointSearchOpen={openSheet === "pointSearch"}
      />
      <PointSearchSheet
        canSelectSimulationTarget={canSelectSimulationTarget}
        isOpen={!mapFocused && openSheet === "pointSearch"}
        onDismiss={closeSheet}
        onMilestoneSelect={acceptMilestone}
        search={milestoneSearch}
      />
      <MapLayersSheet
        isOpen={!mapFocused && openSheet === "layers"}
        onDismiss={closeSheet}
        onVisibilityChange={onVisibilityChange}
        visibility={visibility}
      />
    </>
  );

  /** Open the layer controls without activating railway search. */
  function openLayers(): void {
    setOpenSheet("layers");
  }

  /** Start loading the catalogue before exposing its search sheet. */
  function openPointSearch(): void {
    milestoneSearch.loadRailways();
    setOpenSheet("pointSearch");
  }

  /** Leave the map active when either toolbar sheet is dismissed. */
  function closeSheet(): void {
    setOpenSheet(undefined);
  }

  /** Hand the resolved milestone to the map before dismissing the search sheet. */
  function acceptMilestone(milestone: Milestone): void {
    onMilestoneSelect(milestone);
    closeSheet();
  }

  /** Close the toolbar sheets before entering map-only mode. */
  function applyToolbarFocusChange(change: MapFocusChange): void {
    if (change.focused) closeSheet();
    onMapFocusChange(change);
  }
}
