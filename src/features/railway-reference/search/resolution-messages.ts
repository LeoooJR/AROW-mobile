import type { MilestoneResolution } from "@/features/railway-reference/search/contracts";
import type { RailwayMilestoneRange } from "@arow/contract/domain/railway-milestone-range";

/** Tell the operator when an entered reference falls outside the recorded range. */
export function outOfRangeMilestoneResolution(
  range: RailwayMilestoneRange,
): Extract<MilestoneResolution, { readonly status: "error" }> {
  return {
    message: `Repère hors section. Saisissez une valeur entre ${range.minimumLabel} et ${range.maximumLabel}.`,
    status: "error",
  };
}

/** Distinguish a missing recorded milestone from an unavailable database. */
export function unavailableMilestoneResolution(
  kilometerInput: string,
  metricInput: string,
): MilestoneResolution {
  return {
    message: `Le repère ${kilometerInput}+${metricInput} n’est pas disponible dans cette section.`,
    status: "error",
  };
}

/** Distinguish a failed reference query from a successful lookup with no matching record. */
export function milestoneLookupErrorResolution(): MilestoneResolution {
  return {
    message: "La recherche de ce repère est momentanément indisponible.",
    status: "error",
  };
}
