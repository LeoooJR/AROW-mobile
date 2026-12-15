import { createContext } from "react";
import type { Milestone } from "@arow/contract/domain/milestone";
import type { MapViewport } from "@/types/map-viewport";
import type { MilestoneDisplayInterval } from "@arow/contract/reference/milestone-visibility-class";
import type { MilestoneId } from "@arow/contract/domain/milestone-id";
import type { MilestoneNeighbours } from "@arow/contract/domain/milestone-neighbours";

import type { MilestoneSearchModel } from "@/features/railway-reference/search/contracts";
import type { RailwayMilestoneBounds } from "@arow/contract/domain/railway-milestone-bounds";
import type { RailwaySectionId } from "@arow/contract/domain/railway-section-id";

export interface RailwayReferenceModel {
  readonly findVisibleMilestones: (
    bounds: MapViewport["bounds"],
    interval: MilestoneDisplayInterval,
  ) => Promise<readonly Milestone[]>;
  readonly findMilestoneNeighbours: (
    id: MilestoneId,
  ) => Promise<MilestoneNeighbours | undefined>;
  readonly findRailwayMilestoneBounds: (
    section: RailwaySectionId,
  ) => Promise<RailwayMilestoneBounds>;
  readonly milestoneSearch: MilestoneSearchModel;
}

export const RailwayReferenceContext = createContext<
  RailwayReferenceModel | undefined
>(undefined);
