import type { FeatureCollection, Point } from "geojson";
import { MILESTONE_CIRCLES, milestoneDotLayerId } from "./hit-policy";
import {
  GeoJSONSource,
  Layer,
  type SymbolLayerSpecification,
} from "@maplibre/maplibre-react-native";
import { type ReactElement, useMemo } from "react";
import { useColorScheme } from "react-native";

import { MAP_LAYER_IDS } from "@/components/adapters/map/layer-ids";
import type { Milestone } from "@arow/contract/domain/milestone";
import { resolveColorTheme } from "@/utils/color-theme";
import { MILESTONE_DISPLAY_BANDS } from "@/features/railway-reference/milestone-display";

export interface MilestoneLayerProps {
  readonly data?: readonly Milestone[];
  readonly selectedMilestone?: Milestone;
  readonly visible?: boolean;
}

interface MilestonePalette {
  readonly border: string;
  readonly label: string;
  readonly selected: string;
  readonly surface: string;
}

const MILESTONE_PALETTES = {
  dark: {
    border: "#363632",
    label: "#FAF9F6",
    selected: "#FF7A1A",
    surface: "#10100F",
  },
  light: {
    border: "#E7E7E2",
    label: "#0A0A0A",
    selected: "#FF6A00",
    surface: "#FFFFFF",
  },
} as const satisfies Record<"dark" | "light", MilestonePalette>;

const MIN_LABEL_ZOOM = 13;
type DisplayBand = (typeof MILESTONE_DISPLAY_BANDS)[number];
type MilestoneIntervalFilter = [
  "==",
  ["%", ["get", "positionMeters"], number],
  0,
];
type MilestoneCollection = FeatureCollection<
  Point,
  ReturnType<Milestone["toGeoJSON"]>["properties"]
>;

const LABEL_LAYOUT = {
  "symbol-placement": "point",
  "text-allow-overlap": false,
  "text-anchor": "bottom",
  "text-field": ["get", "label"],
  "text-font": ["Noto Sans Regular"],
  "text-offset": [0, -0.85],
  "text-optional": false,
  "text-padding": 8,
  "text-size": 10,
} satisfies SymbolLayerSpecification["layout"];

const EMPTY_MILESTONES: MilestoneCollection = {
  features: [],
  type: "FeatureCollection",
};
Object.freeze(EMPTY_MILESTONES.features);
Object.freeze(EMPTY_MILESTONES);

/** Preserve the milestone source and render density bands as viewport data changes. */
export default function MilestoneLayer({
  data,
  selectedMilestone,
  visible = true,
}: MilestoneLayerProps): ReactElement {
  const colorScheme = useColorScheme();
  const palette = MILESTONE_PALETTES[resolveColorTheme(colorScheme)];
  const sourceData = useMemo(
    /** Keep the selected point in the source when it drops out of a viewport query. */
    function prepareMilestoneSource(): MilestoneCollection {
      const points = data ?? [];
      const selectionMissing =
        selectedMilestone !== undefined && !points.some(isSelectedPoint);
      const displayed = selectionMissing
        ? [...points, selectedMilestone]
        : points;
      if (displayed.length === 0) return EMPTY_MILESTONES;
      return {
        type: "FeatureCollection",
        features: displayed.map(toGeoJSONFeature),
      };

      /** Match a selected point by its stable railway identity across query results. */
      function isSelectedPoint(point: Milestone): boolean {
        return point.id.value === selectedMilestone?.id.value;
      }

      /** Serialize reference points for the MapLibre source. */
      function toGeoJSONFeature(
        point: Milestone,
      ): ReturnType<Milestone["toGeoJSON"]> {
        return point.toGeoJSON();
      }
    },
    [data, selectedMilestone],
  );
  const visibility = visible ? "visible" : "none";

  return (
    <GeoJSONSource data={sourceData} id="railway-milestones-source">
      {MILESTONE_DISPLAY_BANDS.map(renderMilestoneDots)}
      {selectedMilestone === undefined ? null : (
        <Layer
          filter={["==", ["id"], selectedMilestone.id.value]}
          id={MAP_LAYER_IDS.milestone.selected}
          key={MAP_LAYER_IDS.milestone.selected}
          layout={{ visibility }}
          minzoom={MILESTONE_DISPLAY_BANDS[0].minZoom}
          paint={{
            "circle-color": palette.selected,
            "circle-radius": MILESTONE_CIRCLES.selected.radius,
            "circle-stroke-color": palette.label,
            "circle-stroke-width": MILESTONE_CIRCLES.selected.stroke,
          }}
          type="circle"
        />
      )}
      {MILESTONE_DISPLAY_BANDS.filter(displaysLabels).map(
        renderMilestoneLabels,
      )}
    </GeoJSONSource>
  );

  /** Show the point density for this range without changing the source or its selection. */
  function renderMilestoneDots(band: DisplayBand): ReactElement {
    return (
      <Layer
        id={milestoneDotLayerId(band.intervalMeters)}
        key={band.intervalMeters}
        filter={milestoneIntervalFilter(band.intervalMeters)}
        layout={{ visibility }}
        minzoom={band.minZoom}
        maxzoom={band.maxZoom}
        paint={{
          "circle-color": palette.label,
          "circle-radius": MILESTONE_CIRCLES.normal.radius,
          "circle-stroke-color": palette.border,
          "circle-stroke-width": MILESTONE_CIRCLES.normal.stroke,
        }}
        type="circle"
      />
    );
  }

  /** Omit entire zoom bands that end before labels are legible. */
  function displaysLabels(band: DisplayBand): boolean {
    return (band.maxZoom ?? Infinity) > MIN_LABEL_ZOOM;
  }

  /** Label points in the band and retain the selection label outside its normal interval. */
  function renderMilestoneLabels(
    band: DisplayBand,
    index: number,
  ): ReactElement {
    const eligible = milestoneIntervalFilter(band.intervalMeters);
    const id =
      index === 0
        ? MAP_LAYER_IDS.milestone.labels
        : `${MAP_LAYER_IDS.milestone.labels}-${band.intervalMeters}`;
    return (
      <Layer
        id={id}
        key={band.intervalMeters}
        filter={
          selectedMilestone === undefined
            ? eligible
            : ["any", eligible, ["==", ["id"], selectedMilestone.id.value]]
        }
        layout={{ ...LABEL_LAYOUT, visibility }}
        minzoom={Math.max(MIN_LABEL_ZOOM, band.minZoom)}
        maxzoom={band.maxZoom}
        paint={{
          "text-color": palette.label,
          "text-halo-blur": 0.25,
          "text-halo-color": palette.surface,
          "text-halo-width": 4,
        }}
        type="symbol"
      />
    );
  }

  /** Apply the same milestone interval criterion to dots and their labels. */
  function milestoneIntervalFilter(
    intervalMeters: DisplayBand["intervalMeters"],
  ): MilestoneIntervalFilter {
    return ["==", ["%", ["get", "positionMeters"], intervalMeters], 0];
  }
}
