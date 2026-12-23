import type { MilestoneDisplayInterval } from "@arow/contract/reference/milestone-visibility-class";

interface MilestoneDisplayBand {
  readonly minZoom: number;
  readonly maxZoom?: number;
  readonly intervalMeters: MilestoneDisplayInterval;
}

export const MILESTONE_DISPLAY_BANDS: readonly MilestoneDisplayBand[] = [
  { minZoom: 10, maxZoom: 12, intervalMeters: 1000 },
  { minZoom: 12, maxZoom: 14, intervalMeters: 500 },
  { minZoom: 14, maxZoom: 15, intervalMeters: 100 },
  { minZoom: 15, intervalMeters: 1 },
];

/** Match the viewport zoom to the milestone density that can be read on the map. */
export function milestoneDisplayInterval(
  zoom: number,
): MilestoneDisplayInterval | undefined {
  if (!Number.isFinite(zoom)) return undefined;
  return MILESTONE_DISPLAY_BANDS.find(containsZoom)?.intervalMeters;

  /** Give each zoom boundary to one band and let the highest band extend indefinitely. */
  function containsZoom(band: MilestoneDisplayBand): boolean {
    return zoom >= band.minZoom && zoom < (band.maxZoom ?? Infinity);
  }
}
