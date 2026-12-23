import type { Dispatch } from "react";

import type { PointSearchFormAction } from "@/components/composites/map-toolbar/point-search-sheet/point-search-form-reducer";
import type { Railway } from "@arow/contract/domain/railway";
import type { RailwaySection } from "@arow/contract/domain/railway-section";

export interface PointSearchFormActions {
  readonly changeKilometer: (value: string) => void;
  readonly stepKilometer: (direction: -1 | 1) => void;
  readonly changeMetric: (value: string) => void;
  readonly changeQuery: (query: string) => void;
  readonly resetLine: () => void;
  readonly selectLine: (line: Railway) => void;
  readonly selectSection: (section: RailwaySection) => void;
}

/** Translate input events to the reducer's railway search actions. */
export default function createPointSearchFormActions(
  dispatch: Dispatch<PointSearchFormAction>,
): PointSearchFormActions {
  return {
    /** Edit the kilometer field without replacing an independently entered meter value. */
    changeKilometer(value: string): void {
      dispatch({ field: "kilometer", type: "milestone-input-changed", value });
    },
    /** Edit the meter field without replacing an independently entered kilometer value. */
    changeMetric(value: string): void {
      dispatch({ field: "metric", type: "milestone-input-changed", value });
    },
    /** Use the reducer's section-range policy for each increment or decrement. */
    stepKilometer(direction: -1 | 1): void {
      dispatch({ direction, type: "kilometer-stepped" });
    },
    /** Preserve the line search query independently of which result is selected. */
    changeQuery(query: string): void {
      dispatch({ query, type: "query-changed" });
    },
    /** Return to line selection while retaining the operator's search query. */
    resetLine(): void {
      dispatch({ type: "line-reset" });
    },
    /** Let the reducer decide whether a section choice is required. */
    selectLine(line: Railway): void {
      dispatch({ line, type: "line-selected" });
    },
    /** Start milestone entry with the newly selected section. */
    selectSection(section: RailwaySection): void {
      dispatch({ section, type: "section-selected" });
    },
  };
}
