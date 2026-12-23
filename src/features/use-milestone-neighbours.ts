import { useEffect, useRef } from "react";
import type { Milestone } from "@arow/contract/domain/milestone";
import type { MilestoneNeighbours } from "@arow/contract/domain/milestone-neighbours";
import type { RailwayReferenceModel } from "@/features/railway-reference/context";
import { useSelectionLookup } from "./use-selection-lookup";

type Direction = "previous" | "next";

export interface MilestoneNavigationModel {
  readonly neighbours?: MilestoneNeighbours;
  readonly loading?: boolean;
  readonly retryable?: boolean;
  readonly onPrevious?: () => void;
  readonly onNext?: () => void;
}

/** Support adjacent milestone navigation without applying a result for a superseded selection. */
export function useMilestoneNeighbours(
  milestone: Milestone | undefined,
  findNeighbours: RailwayReferenceModel["findMilestoneNeighbours"],
  onNavigate: (milestone: Milestone) => void,
  onFailure: () => void,
): MilestoneNavigationModel {
  const { state, run } = useSelectionLookup(
    milestone?.id,
    findNeighbours,
    onFailure,
  );
  const navigatedFromSelection = useRef(false);
  useEffect(
    /** Allow a new navigation when the selection or its lookup changes. */
    function resetNavigation(): void {
      navigatedFromSelection.current = false;
    },
    [milestone, findNeighbours, onNavigate, onFailure],
  );

  return {
    neighbours: state.status === "ready" ? state.data : undefined,
    loading: state.status === "loading",
    retryable: state.status === "error",
    onPrevious: navigatePrevious,
    onNext: navigateNext,
  };

  /** Follow the previous recorded point without wrapping at the section start. */
  function navigatePrevious(): void {
    navigate("previous");
  }

  /** Permit only one transition while a selection is being replaced. */
  function navigate(direction: Direction): void {
    if (navigatedFromSelection.current) return;
    run(selectNeighbour);

    /** Treat the absence of an adjacent record as the end of navigation. */
    function selectNeighbour(
      neighbours: MilestoneNeighbours | undefined,
    ): void {
      const target = neighbours?.[direction];
      if (target !== undefined) {
        navigatedFromSelection.current = true;
        onNavigate(target);
      }
    }
  }

  /** Follow the next recorded point without wrapping at the section end. */
  function navigateNext(): void {
    navigate("next");
  }
}
