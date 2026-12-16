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

export default function createPointSearchFormActions(
  dispatch: Dispatch<PointSearchFormAction>,
): PointSearchFormActions {
  return {
    changeKilometer(value: string): void {
      dispatch({ field: "kilometer", type: "milestone-input-changed", value });
    },
    changeMetric(value: string): void {
      dispatch({ field: "metric", type: "milestone-input-changed", value });
    },
    stepKilometer(direction: -1 | 1): void {
      dispatch({ direction, type: "kilometer-stepped" });
    },
    changeQuery(query: string): void {
      dispatch({ query, type: "query-changed" });
    },
    resetLine(): void {
      dispatch({ type: "line-reset" });
    },
    selectLine(line: Railway): void {
      dispatch({ line, type: "line-selected" });
    },
    selectSection(section: RailwaySection): void {
      dispatch({ section, type: "section-selected" });
    },
  };
}
