import { useContext } from "react";

import {
  SimulationContext,
  type SimulationModel,
} from "@/features/simulation/simulation-context";

export type { SimulationState } from "@/features/simulation/simulation-state";
export type UseSimulationResult = SimulationModel;

/** Require the app-level simulator so a consumer cannot silently start without an owner. */
export function useSimulation(): UseSimulationResult {
  const simulation = useContext(SimulationContext);
  if (simulation === undefined) {
    throw new Error("useSimulation must be used within SimulationProvider");
  }
  return simulation;
}
