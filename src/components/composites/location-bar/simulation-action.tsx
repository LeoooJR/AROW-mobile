import { type ReactElement } from "react";
import {
  ActivityIndicator,
  Text,
  useColorScheme,
  View,
  type PressableStateCallbackType,
} from "react-native";

import { simulationActionPalette } from "@/components/composites/location-bar/simulation-action-theme";
import Button from "@/components/primitives/button";
import PlayIcon from "@/components/primitives/icons/play-icon";
import StopIcon from "@/components/primitives/icons/stop-icon";
import {
  isSimulationBusy,
  isSimulationStopRequired,
  type SimulationState,
} from "@/features/simulation/simulation-state";

export const SIMULATION_ACTION_OCCUPIED_HEIGHT = 67;

export interface SimulationActionProps {
  readonly onPress: () => void;
  readonly state: SimulationState;
}

/** Present the action the user can take in the current simulation state. */
export default function SimulationAction({
  onPress,
  state,
}: SimulationActionProps): ReactElement {
  const palette = simulationActionPalette(useColorScheme());
  const busy = isSimulationBusy(state);
  const stopping = isSimulationStopRequired(state);
  const label = describeSimulationAction(state);

  /** Keep the action icon and label readable as the button changes state. */
  function renderActionContent({
    pressed,
  }: PressableStateCallbackType): ReactElement {
    const foreground =
      pressed || busy ? palette.pressedForeground : palette.foreground;
    const idleIcon = stopping ? (
      <StopIcon color={foreground} />
    ) : (
      <PlayIcon color={foreground} />
    );
    return (
      <>
        {busy ? (
          <ActivityIndicator color={foreground} size="small" />
        ) : (
          idleIcon
        )}
        <Text
          className="text-sm font-bold leading-[18px]"
          style={{ color: foreground }}
        >
          {label}
        </Text>
      </>
    );
  }

  return (
    <View
      className="border-t border-border-subtle pt-2.5"
      testID="simulation-primary-action"
    >
      <Button
        aria-busy={busy}
        aria-label={label}
        aria-pressed={stopping}
        className={`flex-row gap-2.5 ${busy ? "bg-text-primary" : ""}`}
        disabled={busy}
        onPress={onPress}
        role="button"
        size="toolbar"
        testID="simulation-play-pause"
        variant="accent"
      >
        {renderActionContent}
      </Button>
    </View>
  );
}

/** Match the action label to progress, recovery, or start. */
function describeSimulationAction(state: SimulationState): string {
  switch (state.status) {
    case "checking":
      return "Vérification en cours";
    case "starting":
      return "Activation en cours";
    case "canceling":
    case "stopping":
      return "Arrêt en cours";
    case "running":
      return "Arrêter la simulation";
    case "error":
      return isSimulationStopRequired(state)
        ? "Réessayer l’arrêt"
        : "Réessayer la simulation";
    default:
      return "Démarrer la simulation";
  }
}
