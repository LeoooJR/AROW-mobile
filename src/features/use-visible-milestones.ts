import { useEffect, useMemo, useState } from "react";
import type { Milestone } from "@arow/contract/domain/milestone";
import type { MapViewport } from "@/types/map-viewport";
import { milestoneDisplayInterval } from "./railway-reference/milestone-display";
import { normalizedViewportBounds } from "@arow/contract/geography/viewport";
import { useRailwayReference } from "./use-railway-reference";

const VIEWPORT_QUERY_DELAY_MS = 150;
const EMPTY_POINTS: readonly Milestone[] = Object.freeze([]);

interface VisibleMilestoneOptions {
  readonly viewport: MapViewport | undefined;
  readonly visible: boolean;
}

interface VisibleMilestoneQuery {
  readonly bounds: NonNullable<ReturnType<typeof normalizedViewportBounds>>;
  readonly interval: NonNullable<ReturnType<typeof milestoneDisplayInterval>>;
}

/** Query display-eligible milestones once the visible map viewport settles. */
export function useVisibleMilestones({
  viewport,
  visible,
}: VisibleMilestoneOptions): readonly Milestone[] {
  const { findVisibleMilestones } = useRailwayReference();
  const [points, setPoints] = useState(EMPTY_POINTS);
  const query = useMemo(
    /** Keep one query stable across updates that leave viewport and visibility unchanged. */
    function prepareViewportQuery(): VisibleMilestoneQuery | undefined {
      if (!visible || viewport === undefined) return;
      const interval = milestoneDisplayInterval(viewport.zoom);
      if (interval === undefined) return;
      const bounds = normalizedViewportBounds(viewport.bounds);
      if (bounds === undefined) return;
      return { bounds, interval };
    },
    [viewport, visible],
  );
  useEffect(
    /** Cancel delayed or obsolete milestone updates when the map viewport changes. */
    function scheduleViewportQuery(): (() => void) | undefined {
      if (query === undefined) return;
      const { bounds, interval } = query;
      let active = true;
      const timer = setTimeout(queryMilestones, VIEWPORT_QUERY_DELAY_MS);
      return cancelViewportQuery;

      /** Keep settled results from older viewports out of the visible layer. */
      function queryMilestones(): void {
        void findVisibleMilestones(bounds, interval).then(
          showMilestones,
          reportQueryFailure,
        );
      }
      /** Apply updates only while the result still belongs to this viewport. */
      function showMilestones(rows: readonly Milestone[]): void {
        if (active) setPoints(rows);
      }
      /** Clear obsolete points if the active railway query fails. */
      function reportQueryFailure(error: unknown): void {
        if (active) {
          setPoints(EMPTY_POINTS);
          console.warn("Unable to load visible railway points", error);
        }
      }
      /** Invalidate pending requests and cancel a query that has yet to start. */
      function cancelViewportQuery(): void {
        active = false;
        clearTimeout(timer);
      }
    },
    [findVisibleMilestones, query],
  );
  return query === undefined ? EMPTY_POINTS : points;
}
