import { useContext } from "react";

import {
  RailwayReferenceContext,
  type RailwayReferenceModel,
} from "@/features/railway-reference/context";

/** Require the owning provider so missing reference infrastructure fails at the caller. */
export function useRailwayReference(): RailwayReferenceModel {
  const value = useContext(RailwayReferenceContext);
  if (value === undefined) {
    throw new Error(
      "useRailwayReference must be used within RailwayReferenceProvider",
    );
  }
  return value;
}
