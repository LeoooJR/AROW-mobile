import { useEffect, useMemo, useState } from "react";

import type { Milestone } from "@arow/contract/domain/milestone";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { type MilestoneResolution } from "@/features/railway-reference/search/contracts";
import { validateMilestoneInput } from "@arow/contract/domain/milestone-input";
import {
  milestoneLookupErrorResolution,
  outOfRangeMilestoneResolution,
  unavailableMilestoneResolution,
} from "@/features/railway-reference/search/resolution-messages";
import type { Railway } from "@arow/contract/domain/railway";
import type { RailwaySection } from "@arow/contract/domain/railway-section";

interface LookupResult {
  readonly idValue: string;
  readonly resolution: MilestoneResolution;
}

interface UseMilestoneResolutionInput {
  readonly findMilestone: (id: MilestoneId) => Promise<Milestone | undefined>;
  readonly kilometer: string;
  readonly line?: Railway;
  readonly metric: string;
  readonly section?: RailwaySection;
}

export default function useMilestoneResolution({
  findMilestone,
  kilometer,
  line,
  metric,
  section,
}: UseMilestoneResolutionInput): MilestoneResolution {
  const { inputResolution, lookup } = useMemo(() => {
    const inputResolution = validateMilestoneInput(
      section?.milestoneRange,
      kilometer,
      metric,
    );
    const lookup =
      line !== undefined &&
      section !== undefined &&
      inputResolution.status === "ready"
        ? new MilestoneId(section.id, inputResolution.positionMeters)
        : undefined;
    return { inputResolution, lookup };
  }, [kilometer, line, metric, section]);
  const idValue = lookup?.value;
  const [result, setResult] = useState<LookupResult>();

  useEffect(() => {
    if (lookup === undefined || idValue === undefined) {
      return;
    }

    const pendingLookup = lookup;
    const pendingIdValue = idValue;
    let active = true;
    async function resolve(): Promise<void> {
      try {
        const milestone = await findMilestone(pendingLookup);
        if (!active) {
          return;
        }

        setResult({
          idValue: pendingIdValue,
          resolution:
            milestone === undefined
              ? unavailableMilestoneResolution(kilometer, metric)
              : { milestone, status: "ready" },
        });
      } catch {
        if (active) {
          setResult({
            idValue: pendingIdValue,
            resolution: milestoneLookupErrorResolution(),
          });
        }
      }
    }

    void resolve();
    return () => {
      active = false;
    };
  }, [findMilestone, idValue, kilometer, lookup, metric]);

  if (inputResolution.status !== "ready") {
    return inputResolution.status === "out-of-range"
      ? outOfRangeMilestoneResolution(inputResolution.range)
      : inputResolution;
  }
  if (lookup === undefined || idValue === undefined) {
    return { status: "incomplete" };
  }
  if (result?.idValue === idValue) {
    return result.resolution;
  }

  return { status: "loading" };
}
