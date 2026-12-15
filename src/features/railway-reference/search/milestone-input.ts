import { outOfRangeMilestoneResolution } from "@/features/railway-reference/search/resolution-messages";
import type { RailwaySection } from "@arow/contract/domain/railway-section";
import { parseMilestoneInputLabel } from "@arow/contract/domain/kilometric-position";

import type { MilestoneInputResolution } from "./contracts";

export function sanitizeMilestonePart(
  value: string,
  maximumLength?: number,
): string {
  const digits = value.replace(/\D/g, "");
  if (maximumLength === undefined) {
    return digits;
  }

  return digits.slice(0, maximumLength);
}

export function parsePastedMilestone(
  value: string,
): { readonly kilometer: string; readonly metric: string } | undefined {
  const normalized = value.trim().replace(/^PK\s*/i, "");
  const parsed = parseMilestoneInputLabel(normalized);
  if (parsed === undefined) {
    return undefined;
  }

  return { kilometer: parsed.kilometer, metric: parsed.metric };
}

export function validateMilestoneInput(
  section: RailwaySection | undefined,
  kilometerInput: string,
  metricInput: string,
): MilestoneInputResolution {
  if (
    section === undefined ||
    !/^\d+$/.test(kilometerInput) ||
    !/^\d{3}$/.test(metricInput)
  ) {
    return { status: "incomplete" };
  }

  const range = section.milestoneRange;
  if (range === undefined) {
    return { status: "incomplete" };
  }

  const parsed = parseMilestoneInputLabel(`${kilometerInput}+${metricInput}`);
  if (parsed === undefined) {
    return { status: "incomplete" };
  }
  const positionMeters = parsed.positionMeters;
  if (
    positionMeters < range.minimumPositionMeters ||
    positionMeters > range.maximumPositionMeters
  ) {
    return outOfRangeMilestoneResolution(range);
  }

  return { positionMeters, status: "ready" };
}
