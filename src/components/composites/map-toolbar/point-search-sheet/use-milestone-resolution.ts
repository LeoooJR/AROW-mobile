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

  useEffect(() => {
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
    const complete = (outcome: LookupOutcome) => {
      if (active)
        setResult({ find: findMilestone, sectionKey, positionMeters, outcome });
    };
    void (async () => {
      try {
        const milestone = await findMilestone(id);
        complete(
          milestone === undefined
            ? { status: "absent" }
            : { status: "found", milestone },
        );
      } catch {
        complete({ status: "failed" });
      }
    })();
    return () => {
      active = false;
    };
  }, [findMilestone, lineCode, positionMeters, sectionKey, sectionRank]);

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
