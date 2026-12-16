import { type ReactElement } from "react";
import { Text, View } from "react-native";

import Button from "@/components/primitives/button";
import type { Milestone } from "@arow/contract/domain/milestone";
import type { MilestoneResolution } from "@/features/railway-reference/search/contracts";

interface PointSearchFooterProps {
  readonly bottomInset: number;
  readonly compact: boolean;
  readonly canSelectSimulationTarget: boolean;
  readonly onMilestoneSelect: (milestone: Milestone) => void;
  readonly resolution: MilestoneResolution;
}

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
      style={{ paddingBottom: Math.max(14, bottomInset) }}
    >
      <Button
        aria-disabled={!ready}
        className={ready ? undefined : "bg-surface-muted"}
        disabled={!ready}
        onPress={() => {
          if (milestone !== undefined) onMilestoneSelect(milestone);
        }}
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
}
