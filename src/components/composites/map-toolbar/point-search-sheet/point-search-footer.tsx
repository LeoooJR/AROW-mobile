import { type ReactElement } from "react";
import { Text, View } from "react-native";

import Button from "@/components/primitives/button";
import type { Milestone } from "@arow/contract/domain/milestone";
import type { MilestoneResolution } from "@/features/railway-reference/search/contracts";

const MIN_FOOTER_BOTTOM_INSET = 14;

interface PointSearchFooterProps {
  readonly bottomInset: number;
  readonly compact: boolean;
  readonly canSelectSimulationTarget: boolean;
  readonly onMilestoneSelect: (milestone: Milestone) => void;
  readonly resolution: MilestoneResolution;
}

/** Enable a search result for simulation only after it has resolved to a recorded milestone. */
export default function PointSearchFooter({
  bottomInset,
  compact,
  canSelectSimulationTarget,
  onMilestoneSelect,
  resolution,
}: PointSearchFooterProps): ReactElement {
  const milestone =
    canSelectSimulationTarget && resolution.status === "ready"
      ? resolution.milestone
      : undefined;
  const ready = milestone !== undefined;

  return (
    <View
      className={`border-t border-border-subtle bg-canvas pt-2.5 ${compact ? "px-3" : "px-4"}`}
      style={{ paddingBottom: Math.max(MIN_FOOTER_BOTTOM_INSET, bottomInset) }}
    >
      <Button
        aria-disabled={!ready}
        className={ready ? undefined : "bg-surface-muted"}
        disabled={!ready}
        onPress={selectResolvedPoint}
        role="button"
        size="form"
        testID="use-selected-point"
        variant="foreground"
      >
        <Text
          className={`text-sm font-bold ${ready ? "text-canvas" : "text-text-muted"}`}
        >
          Utiliser ce point
        </Text>
      </Button>
    </View>
  );

  /** Hand off a point only while the current resolution remains eligible. */
  function selectResolvedPoint(): void {
    if (milestone !== undefined) onMilestoneSelect(milestone);
  }
}
