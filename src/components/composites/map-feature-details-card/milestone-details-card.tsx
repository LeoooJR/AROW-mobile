import type { ReactElement } from "react";
import { View } from "react-native";
import type { Milestone } from "@arow/contract/domain/milestone";
import Divider from "@/components/primitives/divider";
import { formatGeographicCoordinates } from "@arow/contract/geography/location-format";
import MapFeatureDetailsFrame from "./map-feature-details-frame";
import MapFeatureDetailsFacts from "./map-feature-details-facts";
import MapFeatureDetailsFact from "./map-feature-details-fact";
import MilestoneUsePointButton from "./milestone-use-point-button";
import MilestoneNavigation, {
  type MilestoneNavigationProps,
} from "./milestone-navigation";

export interface MilestoneDetailsCardProps extends MilestoneNavigationProps {
  readonly bottomOffset?: number;
  readonly feature: Milestone;
  readonly onClose: () => void;
  readonly onUsePoint: (milestone: Milestone) => void;
  readonly usePointDisabled: boolean;
  readonly showSimulationAction?: boolean;
}

/** Present a recorded milestone and the actions available from that selection. */
export default function MilestoneDetailsCard({
  feature,
  neighbours,
  loading,
  retryable,
  onPrevious,
  onNext,
  onUsePoint,
  usePointDisabled,
  showSimulationAction = false,
  ...props
}: MilestoneDetailsCardProps): ReactElement {
  return (
    <MapFeatureDetailsFrame
      {...props}
      showSimulationAction={showSimulationAction}
      eyebrow="Point kilométrique"
      title={`PK ${feature.label}`}
      footer={
        <>
          <MilestoneNavigation
            neighbours={neighbours}
            loading={loading}
            retryable={retryable}
            onPrevious={onPrevious}
            onNext={onNext}
          />
          {!showSimulationAction && !usePointDisabled ? (
            <View className="mt-[12px] border-t border-border-subtle pt-[12px] dark:border-[#4D4D4D]">
              <MilestoneUsePointButton
                disabled={false}
                onPress={prepareSelection}
              />
            </View>
          ) : null}
        </>
      }
    >
      <MapFeatureDetailsFacts
        lineCode={feature.lineCode}
        sectionRank={feature.sectionRank}
        milestone={feature.label}
      />
      <Divider className="bg-border-subtle dark:bg-[#4D4D4D]" />
      <View className="pt-[10px]">
        <MapFeatureDetailsFact
          label="Coordonnées"
          value={formatGeographicCoordinates(feature.coordinates, "W")}
        />
      </View>
    </MapFeatureDetailsFrame>
  );

  /** Prepare the currently selected map milestone when the operator explicitly chooses it. */
  function prepareSelection(): void {
    onUsePoint(feature);
  }
}
