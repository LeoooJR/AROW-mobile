import type {
  PressEvent,
  PressEventWithFeatures,
} from "@maplibre/maplibre-react-native";
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import type { NativeSyntheticEvent } from "react-native";
import type { MapFeature } from "@/types/map-feature";
import type { MapProps } from "./map-props";
import {
  pickMapFeature,
  type FeatureQueryMap,
  type MapFeaturePickOptions,
} from "./feature-picker";

interface MapFeaturePressOptions extends Omit<MapFeaturePickOptions, "point"> {
  readonly map: RefObject<FeatureQueryMap | null>;
  readonly ready: RefObject<boolean>;
  readonly onFeaturePress?: (feature: MapFeature) => void;
  readonly milestoneData: MapProps["milestoneData"];
  readonly railwayData: MapProps["railwayData"];
}

interface MapFeaturePressResult {
  readonly onPress: (
    event: NativeSyntheticEvent<PressEvent | PressEventWithFeatures>,
  ) => void;
  readonly invalidate: () => void;
}

/** Keep asynchronous native hit results tied to the tap and viewport that initiated them. */
export function useMapFeaturePress(
  options: MapFeaturePressOptions,
): MapFeaturePressResult {
  const revision = useRef(0);
  const mounted = useRef(false);
  const invalidate = useCallback(
    /** Advance the request identity when a newer tap or viewport supersedes it. */
    function invalidateFeaturePress(): void {
      revision.current++;
    },
    [],
  );

  useLayoutEffect(
    /** Invalidate pending hits when the map owner unmounts. */
    function observeMapLifetime(): () => void {
      mounted.current = true;
      return cancelFeaturePress;

      /** Prevent a completed query from publishing to an unmounted map. */
      function cancelFeaturePress(): void {
        mounted.current = false;
        invalidate();
      }
    },
    [invalidate],
  );

  useLayoutEffect(invalidate, [
    invalidate,
    options.selectedFeature,
    options.railwayAvailable,
    options.visibility.milestone,
    options.visibility.railway,
    options.milestoneData,
    options.railwayData,
    options.onFeaturePress,
  ]);

  const onPress = useCallback(
    /** Ignore touches until the renderer and selection consumer can accept a hit. */
    function queryMapPress(
      event: NativeSyntheticEvent<PressEvent | PressEventWithFeatures>,
    ): void {
      invalidate();
      const map = options.map.current;
      if (
        map === null ||
        !options.ready.current ||
        options.onFeaturePress === undefined
      )
        return;

      const request = revision.current;
      void pickMapFeature(
        map,
        { ...options, point: event.nativeEvent.point },
        isCurrent,
      ).then(publishFeature, reportHitFailure);

      /** A changed map, readiness state, or revision makes the query's coordinates obsolete. */
      function isCurrent(): boolean {
        return (
          mounted.current &&
          options.ready.current &&
          options.map.current === map &&
          request === revision.current
        );
      }

      /** A missing or stale hit must leave the previous selection intact. */
      function publishFeature(feature: MapFeature | undefined): void {
        if (feature !== undefined && isCurrent())
          options.onFeaturePress?.(feature);
      }

      /** Report failures of active queries without including coordinates in diagnostics. */
      function reportHitFailure(): void {
        if (isCurrent())
          console.warn("Could not query the map for a tapped railway feature");
      }
    },
    [invalidate, options],
  );

  return { onPress, invalidate };
}
