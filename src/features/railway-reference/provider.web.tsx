import { type ReactElement } from "react";
import type { Milestone } from "@arow/contract/domain/milestone";

import {
  RailwayReferenceContext,
  type RailwayReferenceModel,
} from "@/features/railway-reference/context";
import type { RailwayReferenceProviderProps } from "@/features/railway-reference/provider";

const EMPTY_POINTS: readonly Milestone[] = [];

const UNAVAILABLE_REFERENCE: RailwayReferenceModel = {
  /** Keep the web map fallback free of milestone markers without requesting SQLite. */
  async findVisibleMilestones(): Promise<readonly Milestone[]> {
    return EMPTY_POINTS;
  },
  /** No adjacent recorded milestone can be resolved without a native reference database. */
  async findMilestoneNeighbours(): Promise<undefined> {
    return undefined;
  },
  /** Keep both section boundaries absent when the native reference database is unavailable. */
  async findRailwayMilestoneBounds(): ReturnType<
    RailwayReferenceModel["findRailwayMilestoneBounds"]
  > {
    return {};
  },
  milestoneSearch: {
    /** Keep searches unresolved on the browser while its reference capability is unavailable. */
    async findMilestone(): Promise<undefined> {
      return undefined;
    },
    /** The browser provider has no native catalogue to start loading. */
    loadRailways(): void {},
    state: { status: "unavailable" },
  },
};

/** Supply railway reference capabilities independently of the route that consumes them. */
export default function RailwayReferenceProvider({
  children,
}: RailwayReferenceProviderProps): ReactElement {
  return (
    <RailwayReferenceContext.Provider value={UNAVAILABLE_REFERENCE}>
      {children}
    </RailwayReferenceContext.Provider>
  );
}
