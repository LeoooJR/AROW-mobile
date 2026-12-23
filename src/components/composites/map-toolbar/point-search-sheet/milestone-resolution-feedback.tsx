import { type ReactElement } from "react";
import { Text, View } from "react-native";

import type { MilestoneResolution } from "@/features/railway-reference/search/contracts";
import type { Railway } from "@arow/contract/domain/railway";
import { formatGeographicCoordinates } from "@arow/contract/geography/location-format";

interface MilestoneResolutionFeedbackProps {
  readonly resolution: MilestoneResolution;
  readonly selectedLine?: Railway;
}

/** Show the outcome of an exact milestone lookup before the user adopts its result. */
export default function MilestoneResolutionFeedback({
  resolution,
  selectedLine,
}: MilestoneResolutionFeedbackProps): ReactElement | null {
  if (resolution.status === "loading") {
    return (
      <Text
        className="mt-2 text-[11px] font-semibold leading-4 text-text-muted"
        role="status"
      >
        Recherche du repère…
      </Text>
    );
  }

  if (resolution.status === "error") {
    return (
      <Text
        className="mt-2 text-[11px] font-semibold leading-4 text-error"
        role="alert"
      >
        {resolution.message}
      </Text>
    );
  }

  if (resolution.status !== "ready" || selectedLine === undefined) {
    return null;
  }

  return (
    <View
      className="mt-2.5 rounded-lg border border-border-subtle bg-surface px-3 py-2.5"
      testID="resolved-point-summary"
    >
      <Text className="text-[13px] font-semibold leading-5 text-text-primary">
        {selectedLine.name} · section {resolution.milestone.sectionRank} ·{" "}
        {resolution.milestone.label}
      </Text>
      <Text className="mt-0.5 font-mono text-[10px] leading-4 text-text-muted">
        {formatGeographicCoordinates(resolution.milestone.coordinates, "W")}
      </Text>
    </View>
  );
}
