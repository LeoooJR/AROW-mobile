import { useEffect, useState } from "react";

import type { Milestone } from "@arow/contract/domain/milestone";
import { validateMilestoneInput } from "@arow/contract/domain/milestone-input";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import type { RailwaySection } from "@arow/contract/domain/railway-section";
import type { MilestoneResolution } from "@/features/railway-reference/search/contracts";
import {
  milestoneLookupErrorResolution,
  outOfRangeMilestoneResolution,
  unavailableMilestoneResolution,
} from "@/features/railway-reference/search/resolution-messages";

type FindMilestone = (id: MilestoneId) => Promise<Milestone | undefined>;
type LookupOutcome =
  | { readonly status: "found"; readonly milestone: Milestone }
  | { readonly status: "absent" | "failed" };

interface UseMilestoneResolutionInput {
  readonly findMilestone: FindMilestone;
  readonly kilometer: string;
  readonly metric: string;
  readonly section?: RailwaySection;
}

/** Resolve the current canonical railway input without accepting an obsolete response. */
export default function useMilestoneResolution({
  findMilestone,
  kilometer,
  metric,
  section,
}: UseMilestoneResolutionInput): MilestoneResolution {
  const input = validateMilestoneInput(
    section?.milestoneRange,
    kilometer,
    metric,
  );
  const positionMeters =
    input.status === "ready" ? input.positionMeters : undefined;
  const lineCode = section?.id.lineCode;
  const sectionRank = section?.id.sectionRank;
  const sectionKey = section?.id.value;
  const [result, setResult] = useState<{
    readonly find: FindMilestone;
    readonly sectionKey: string;
    readonly positionMeters: number;
    readonly outcome: LookupOutcome;
  }>();

  useEffect(
    /** Resolve canonical identities, so editing display text alone does not restart the SQL query. */
    function resolveCanonicalMilestone(): (() => void) | undefined {
      if (
        lineCode === undefined ||
        sectionRank === undefined ||
        sectionKey === undefined ||
        positionMeters === undefined
      ) {
        return;
      }
      const id = new MilestoneId(
        new RailwaySectionId(lineCode, sectionRank),
        positionMeters,
      );
      let active = true;
      const request = { find: findMilestone, sectionKey, positionMeters };
      void lookupExactMilestone();
      return discardLookup;

      /** Preserve lookup failure separately from the absence of an exact recorded point. */
      async function lookupExactMilestone(): Promise<void> {
        try {
          const milestone = await findMilestone(id);
          completeLookup(
            milestone === undefined
              ? { status: "absent" }
              : { status: "found", milestone },
          );
        } catch {
          completeLookup({ status: "failed" });
        }
      }

      /** Publish only while this canonical identity still owns the effect. */
      function completeLookup(outcome: LookupOutcome): void {
        if (active) setResult({ ...request, outcome });
      }

      /** Retire the older result as soon as its identity changes or unmounts. */
      function discardLookup(): void {
        active = false;
      }
    },
    [findMilestone, lineCode, positionMeters, sectionKey, sectionRank],
  );

  if (input.status === "out-of-range")
    return outOfRangeMilestoneResolution(input.range);
  if (positionMeters === undefined || sectionKey === undefined) {
    return { status: "incomplete" };
  }
  if (
    result?.find !== findMilestone ||
    result.sectionKey !== sectionKey ||
    result.positionMeters !== positionMeters
  ) {
    return { status: "loading" };
  }
  switch (result.outcome.status) {
    case "found":
      return { status: "ready", milestone: result.outcome.milestone };
    case "absent":
      return unavailableMilestoneResolution(kilometer, metric);
    case "failed":
      return milestoneLookupErrorResolution();
  }
}
