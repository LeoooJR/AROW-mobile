import type { GeographicBounds } from "@arow/contract/geography/viewport";

export interface MapViewport {
  readonly bounds: GeographicBounds;
  readonly zoom: number;
}
