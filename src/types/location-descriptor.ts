import type { GeographicCoordinatesWithHeading } from "@arow/contract/coordinates";

export interface LocationDescriptor extends GeographicCoordinatesWithHeading {
  readonly accuracy: number | null;
}
