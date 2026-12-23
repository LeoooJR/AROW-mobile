import { useMemo, useReducer } from "react";

import createPointSearchFormActions from "@/components/composites/map-toolbar/point-search-sheet/point-search-form-actions";
import type PointSearchFormModel from "@/components/composites/map-toolbar/point-search-sheet/point-search-form-model";
import pointSearchFormReducer, {
  INITIAL_POINT_SEARCH_FORM_STATE,
  selectedLine,
  selectedSection,
} from "@/components/composites/map-toolbar/point-search-sheet/point-search-form-reducer";
import useMilestoneResolution from "@/components/composites/map-toolbar/point-search-sheet/use-milestone-resolution";
import type { MilestoneSearchModel } from "@/features/railway-reference/search/contracts";
import {
  isRailwayQueryReady,
  searchRailways,
} from "@arow/contract/reference/railway-search";
import type { Railway } from "@arow/contract/domain/railway";

const EMPTY_RAILWAYS: readonly Railway[] = [];

/** Join form transitions with asynchronous catalogue and milestone lookup. */
export default function usePointSearchForm(
  search: MilestoneSearchModel,
): PointSearchFormModel {
  const [state, dispatch] = useReducer(
    pointSearchFormReducer,
    INITIAL_POINT_SEARCH_FORM_STATE,
  );
  const {
    changeKilometer,
    changeMetric,
    stepKilometer,
    changeQuery,
    resetLine,
    selectLine: selectSearchLine,
    selectSection: selectSearchSection,
  } = useMemo(
    /** Keep input callbacks stable while the form uses the same reducer. */
    function bindSearchFormActions(): ReturnType<
      typeof createPointSearchFormActions
    > {
      return createPointSearchFormActions(dispatch);
    },
    [dispatch],
  );
  const railways =
    search.state.status === "ready" ? search.state.railways : EMPTY_RAILWAYS;
  const results = useMemo(
    /** Filter the loaded catalogue without repeating the search on unrelated form updates. */
    function resolveLineSearchResults(): ReturnType<typeof searchRailways> {
      return searchRailways(railways, state.query);
    },
    [railways, state.query],
  );
  const line = selectedLine(state.selection);
  const section = selectedSection(state.selection);
  const resolution = useMilestoneResolution({
    findMilestone: search.findMilestone,
    kilometer: state.input.kilometer,
    metric: state.input.metric,
    section,
  });

  return {
    line: {
      changeQuery,
      query: state.query,
      queryReady: isRailwayQueryReady(state.query),
      reset: resetLine,
      results,
      select: selectSearchLine,
      selected: line,
    },
    milestone: {
      changeKilometer,
      changeMetric,
      kilometer: state.input.kilometer,
      line,
      metric: state.input.metric,
      resolution,
      section,
      stepKilometer,
    },
    section: {
      line,
      select: selectSearchSection,
      selected: section,
    },
  };
}
