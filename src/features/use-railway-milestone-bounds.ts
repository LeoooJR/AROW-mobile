import type { RailwayMilestoneBounds } from "@arow/contract/domain/railway-milestone-bounds";
import type { RailwayReferenceModel } from "@/features/railway-reference/context";
import type { RailwaySection } from "@arow/contract/domain/railway-section";
import type { GeographicCoordinates } from "@arow/contract/coordinates";
import { useSelectionLookup } from "./use-selection-lookup";

type Boundary = "first" | "last";

export interface RailwayMilestoneBoundsModel {
  readonly bounds?: RailwayMilestoneBounds;
  readonly loading: boolean;
  readonly retryable: boolean;
  readonly onFirst: () => void;
  readonly onLast: () => void;
}

/** Expose recorded section boundaries even when they require an on-demand retry. */
export function useRailwayMilestoneBounds(
  section: RailwaySection | undefined,
  findBounds: RailwayReferenceModel["findRailwayMilestoneBounds"],
  onFocus: (coordinates: GeographicCoordinates) => void,
  onFailure: () => void,
): RailwayMilestoneBoundsModel {
  const { state, run } = useSelectionLookup(section?.id, findBounds, onFailure);
  return {
    bounds: state.status === "ready" ? state.data : undefined,
    loading: state.status === "loading",
    retryable: state.status === "error",
    onFirst: focusFirstRecordedMilestone,
    onLast: focusLastRecordedMilestone,
  };

  /** Anchor exploration at the first milestone recorded for this section. */
  function focusFirstRecordedMilestone(): void {
    focus("first");
  }

  /** Keep the existing map focus when a section has no recorded boundary. */
  function focus(boundary: Boundary): void {
    run(focusRecordedBoundary);

    /** Recenter using the database position, which may differ from the geometry endpoint. */
    function focusRecordedBoundary(bounds: RailwayMilestoneBounds): void {
      const milestone = bounds?.[boundary];
      if (milestone !== undefined) onFocus(milestone.coordinates);
    }
  }

  /** Anchor exploration at the last milestone recorded for this section. */
  function focusLastRecordedMilestone(): void {
    focus("last");
  }
}
