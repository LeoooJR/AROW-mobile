import * as Location from "expo-location";
import { Linking } from "react-native";

import type { LocationDescriptor } from "@/types/location-descriptor";

const LOCATION_UPDATE_DISTANCE_METRES = 5;
const LOCATION_UPDATE_INTERVAL_MS = 5_000;
const FULL_HEADING_DEGREES = 360;

export interface LocationPermission {
  readonly granted: boolean;
  readonly undetermined: boolean;
  readonly canAskAgain: boolean;
}

export interface LocationUpdate {
  readonly position: LocationDescriptor;
  readonly mocked: boolean;
}

export interface LocationWatcher {
  remove(): void;
}

export interface RealLocationSource {
  getPermission(): Promise<LocationPermission>;
  requestPermission(): Promise<LocationPermission>;
  hasServicesEnabled(): Promise<boolean>;
  watch(
    update: (location: LocationUpdate) => void,
    error: () => void,
  ): Promise<LocationWatcher>;
  openSettings(): Promise<void>;
}

/** Preserve the distinction between an unanswered Android prompt and a denial. */
function permissionFromResponse(
  response: Location.LocationPermissionResponse,
): LocationPermission {
  return {
    granted: response.granted,
    canAskAgain: response.canAskAgain,
    undetermined: response.status === Location.PermissionStatus.UNDETERMINED,
  };
}

/** Keep unavailable headings explicit and normalize platform bearings for the map. */
function descriptorFromLocation(
  location: Location.LocationObject,
): LocationDescriptor {
  const heading = location.coords.heading;
  return {
    accuracy: location.coords.accuracy,
    heading:
      heading === null || !Number.isFinite(heading) || heading < 0
        ? null
        : heading % FULL_HEADING_DEGREES,
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
  };
}

export const realLocationSource: RealLocationSource = {
  /** Observe the existing foreground grant before deciding whether to show a prompt. */
  async getPermission(): Promise<LocationPermission> {
    return permissionFromResponse(
      await Location.getForegroundPermissionsAsync(),
    );
  },

  /** Request access for an explicit user action while retaining the platform's recovery information. */
  async requestPermission(): Promise<LocationPermission> {
    return permissionFromResponse(
      await Location.requestForegroundPermissionsAsync(),
    );
  },

  /** Keep the device-wide Location setting distinct from the app's permission. */
  hasServicesEnabled: Location.hasServicesEnabledAsync,

  /** Open the app settings when Android no longer offers the runtime prompt. */
  openSettings(): Promise<void> {
    return Linking.openSettings();
  },

  /** Request fixes at the map's navigation cadence and preserve Android's mock marker. */
  watch(
    update: (location: LocationUpdate) => void,
    error: () => void,
  ): Promise<LocationWatcher> {
    return Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        distanceInterval: LOCATION_UPDATE_DISTANCE_METRES,
        timeInterval: LOCATION_UPDATE_INTERVAL_MS,
      },
      publishLocation,
      error,
    );

    /** Adapt the native fix before exposing it to the location watcher. */
    function publishLocation(location: Location.LocationObject): void {
      update({
        position: descriptorFromLocation(location),
        mocked: location.mocked === true,
      });
    }
  },
};
