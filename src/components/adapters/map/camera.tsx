import {
  Camera,
  type CameraRef,
  type InitialViewState,
} from "@maplibre/maplibre-react-native";
import {
  type ReactElement,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { useReducedMotion } from "react-native-reanimated";

import type { GeographicCoordinates } from "@arow/contract/coordinates";

export interface MapCameraProps {
  readonly focusLocation?: GeographicCoordinates;
  readonly focusRequest?: number;
  readonly location?: GeographicCoordinates;
  readonly recenterRequest?: number;
}

interface CameraTarget {
  readonly center: [number, number];
  readonly zoom: number;
}

type CameraTargetOwner = "focus" | "location" | "world";

interface MapCameraState {
  readonly focusRequest?: number;
  readonly hasLocation: boolean;
  readonly owner: CameraTargetOwner;
  readonly recenterRequest?: number;
  readonly target: CameraTarget;
}

interface MapCameraSettings {
  readonly initialViewState: InitialViewState;
  readonly locationZoom: number;
  readonly transitionDurationMs: number;
  readonly worldTarget: CameraTarget;
}

const DEFAULT_MAP_CAMERA_SETTINGS = {
  initialViewState: {
    bearing: 0,
    center: [0, 0],
    pitch: 0,
    zoom: 0,
  },
  locationZoom: 15,
  transitionDurationMs: 700,
  worldTarget: {
    center: [0, 0],
    zoom: 0,
  },
} satisfies MapCameraSettings;

/** Translate domain coordinates to the longitude-first order required by the map camera. */
function locationCameraTarget(location: GeographicCoordinates): CameraTarget {
  return {
    center: [location.longitude, location.latitude],
    zoom: DEFAULT_MAP_CAMERA_SETTINGS.locationZoom,
  };
}

/** Seed camera behavior before the first live fix or explicit map focus action. */
function initialCameraState({
  location,
  focusRequest,
  recenterRequest,
}: MapCameraProps): MapCameraState {
  return {
    focusRequest,
    hasLocation: location !== undefined,
    owner: location === undefined ? "world" : "location",
    recenterRequest,
    target:
      location === undefined
        ? DEFAULT_MAP_CAMERA_SETTINGS.worldTarget
        : locationCameraTarget(location),
  };
}

/** Keep automatic location following and explicit focus requests from competing for the camera. */
function deriveCameraState(
  current: MapCameraState,
  { focusLocation, focusRequest, location, recenterRequest }: MapCameraProps,
): MapCameraState {
  const focusChanged = current.focusRequest !== focusRequest;
  const recenterChanged = current.recenterRequest !== recenterRequest;
  const hasLocation = location !== undefined;
  const locationChanged = current.hasLocation !== hasLocation;
  const nextInputs = { focusRequest, hasLocation, recenterRequest };

  if (focusChanged && focusLocation !== undefined) {
    return {
      ...nextInputs,
      owner: "focus",
      target: locationCameraTarget(focusLocation),
    };
  }

  const firstUnclaimedFix = !current.hasLocation && current.owner !== "focus";
  if (location !== undefined && (recenterChanged || firstUnclaimedFix)) {
    return {
      ...nextInputs,
      owner: "location",
      target: locationCameraTarget(location),
    };
  }

  const lostFollowedLocation =
    current.hasLocation && !hasLocation && current.owner === "location";
  if (lostFollowedLocation) {
    return {
      ...nextInputs,
      owner: "world",
      target: DEFAULT_MAP_CAMERA_SETTINGS.worldTarget,
    };
  }

  const inputsChanged = focusChanged || recenterChanged || locationChanged;
  return inputsChanged ? { ...current, ...nextInputs } : current;
}

/** Apply the current viewport target while respecting the user's reduced-motion preference. */
export default function MapCamera(props: MapCameraProps): ReactElement {
  const { focusLocation, focusRequest, location, recenterRequest } = props;
  const reduceMotion = useReducedMotion();
  const cameraRef = useRef<CameraRef>(null);
  const duration = reduceMotion
    ? 0
    : DEFAULT_MAP_CAMERA_SETTINGS.transitionDurationMs;
  const [cameraState, setCameraState] = useState<MapCameraState>(
    /** Initialize the target from an existing live fix when one is already available. */
    function initializeCameraState(): MapCameraState {
      return initialCameraState(props);
    },
  );
  const derivedCameraState = deriveCameraState(cameraState, props);

  if (derivedCameraState !== cameraState) {
    setCameraState(derivedCameraState);
  }

  useRequestedCameraMovement({
    cameraRef,
    location,
    request: recenterRequest,
    duration,
  });
  useRequestedCameraMovement({
    cameraRef,
    location: focusLocation,
    request: focusRequest,
    duration,
  });

  return (
    <Camera
      bearing={0}
      center={cameraState.target.center}
      duration={duration}
      easing="ease"
      initialViewState={DEFAULT_MAP_CAMERA_SETTINGS.initialViewState}
      pitch={0}
      ref={cameraRef}
      testID="arow-map-camera"
      zoom={cameraState.target.zoom}
    />
  );
}

interface RequestedCameraMovement {
  readonly cameraRef: RefObject<CameraRef | null>;
  readonly location: GeographicCoordinates | undefined;
  readonly request: number | undefined;
  readonly duration: number;
}

/** Apply each explicit camera request once, even when the coordinates have not changed. */
function useRequestedCameraMovement({
  cameraRef,
  location,
  request,
  duration,
}: RequestedCameraMovement): void {
  const lastRequest = useRef(request);
  useEffect(
    /** Ignore continuous fix updates when the operator has not made a new movement request. */
    function moveToRequestedLocation(): void {
      if (lastRequest.current === request) return;
      lastRequest.current = request;
      if (location === undefined) return;

      const target = locationCameraTarget(location);
      cameraRef.current?.easeTo({
        bearing: 0,
        center: target.center,
        duration,
        easing: "ease",
        pitch: 0,
        zoom: target.zoom,
      });
    },
    [cameraRef, location, request, duration],
  );
}
