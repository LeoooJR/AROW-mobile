import {
  decodeNotificationVisibility,
  decodeReadiness,
  decodeSnapshot,
  decodeStartResult,
  decodeStopResult,
  NativeContractError,
} from "./decode-native-result";
import {
  NATIVE_ERROR_CODES,
  NATIVE_READINESS_ERROR_CODES,
  type NativeRunningSnapshot,
  type NativeStopResult,
} from "./native-contracts";

test.each([{ visible: true }, { visible: false }])(
  "accepts boolean notification visibility $visible",

  /** Preserve the visibility state supplied by Android. */
  function acceptsActualNotificationVisibility({
    visible,
  }: {
    readonly visible: boolean;
  }): void {
    expect(decodeNotificationVisibility(visible)).toBe(visible);
  },
);
test.each([undefined, null, 0, "false", [], {}])(
  "rejects malformed notification visibility %j",

  /** Require actual visibility before relying on a native notification result. */
  function rejectsNonBooleanNotificationVisibility(value: unknown): void {
    expect(() => decodeNotificationVisibility(value)).toThrow(
      NativeContractError,
    );
  },
);

test(
  "accepts readiness and harmless additional fields",
  acceptsReadinessAndHarmlessAdditionalFields,
);

/** Accepts readiness and harmless additional fields. */
function acceptsReadinessAndHarmlessAdditionalFields(): void {
  expect(decodeReadiness({ ready: true, extra: 1 })).toEqual({ ready: true });
}
test.each(NATIVE_READINESS_ERROR_CODES)(
  "decodes readiness failure %s",
  decodesKnownReadinessFailure,
);

/** Every readiness blocker exported by Android must survive the native decode boundary. */ function decodesKnownReadinessFailure(
  code:
    | "MOCK_PROVIDER_NOT_SELECTED"
    | "LOCATION_SERVICES_DISABLED"
    | "LOCATION_PERMISSION_REQUIRED"
    | "READINESS_CHECK_FAILED",
): void {
  expect(decodeReadiness({ ready: false, code })).toEqual({
    ready: false,
    code,
  });
}
test.each([
  null,
  [],
  true,
  {},
  { ready: "true" },
  { ready: false },
  { ready: false, code: "APPLY_FAILED" },
])(
  "rejects malformed readiness %j",
  /** Keep incomplete or unrecognized prerequisites outside the simulation state machine. */
  function rejectsInvalidReadiness(value: unknown): void {
    expect(() => decodeReadiness(value)).toThrow(NativeContractError);
  },
);
test(
  "decodes stopped without treating stale fields as an applied position",
  decodesStoppedWithoutTreatingStaleFieldsAsAppliedPosition,
);

/** Decodes stopped without treating stale fields as an applied position. */
function decodesStoppedWithoutTreatingStaleFieldsAsAppliedPosition(): void {
  expect(decodeSnapshot({ status: "stopped", latitude: 1 })).toEqual({
    status: "stopped",
  });
}
test.each(["starting", "running"] as const)(
  "decodes %s coordinates including zero",
  decodesCoordinateSnapshots,
);

/** The equator and prime meridian must remain valid in both starting and running snapshots. */ function decodesCoordinateSnapshots(
  status: "starting" | "running",
): void {
  expect(decodeSnapshot({ status, latitude: 0, longitude: 0 })).toEqual({
    status,
    latitude: 0,
    longitude: 0,
  });
  expect(decodeSnapshot({ status, latitude: -90, longitude: 180 })).toEqual({
    status,
    latitude: -90,
    longitude: 180,
  });
}
test.each([undefined, null, "1", NaN, Infinity, -Infinity, 91, -91])(
  "rejects invalid latitude %s",
  rejectsInvalidLatitudes,
);

/** Invalid native latitudes must not become applied simulation positions. */ function rejectsInvalidLatitudes(
  latitude: string | number | null | undefined,
): void {
  for (const status of ["running", "starting"]) {
    expect(() => decodeSnapshot({ status, latitude, longitude: 0 })).toThrow(
      NativeContractError,
    );
  }
}
test.each([undefined, null, "1", NaN, Infinity, -Infinity, 181, -181])(
  "rejects invalid longitude %s",
  rejectsInvalidLongitudes,
);

/** Invalid native longitudes must not become applied simulation positions. */ function rejectsInvalidLongitudes(
  longitude: string | number | null | undefined,
): void {
  expect(() =>
    decodeSnapshot({ status: "running", latitude: 0, longitude }),
  ).toThrow(NativeContractError);
}
test.each(NATIVE_ERROR_CODES)(
  "decodes error %s with explicit provider ownership",
  preservesNativeFailureOwnership,
);

/** The recovery policy needs actual ownership even when two failures share an error code. */ function preservesNativeFailureOwnership(
  code:
    | "MOCK_PROVIDER_NOT_SELECTED"
    | "LOCATION_SERVICES_DISABLED"
    | "LOCATION_PERMISSION_REQUIRED"
    | "READINESS_CHECK_FAILED"
    | "APPLY_FAILED"
    | "START_FAILED"
    | "CLEANUP_FAILED",
): void {
  for (const ownsProviders of [true, false]) {
    expect(
      decodeSnapshot({
        status: "error",
        code,
        ownsProviders,
        latitude: 1,
        longitude: 2,
      }),
    ).toEqual({ status: "error", code, ownsProviders });
  }
}
test.each([
  null,
  [],
  {},
  { status: "unknown" },
  { status: "error", ownsProviders: true },
  { status: "error", code: "UNKNOWN", ownsProviders: false },
  { status: "error", code: "CLEANUP_FAILED" },
  { status: "error", code: "CLEANUP_FAILED", ownsProviders: "true" },
])(
  "rejects malformed snapshot %j",
  /** Keep unrecognized or incomplete provider states outside the native bridge contract. */
  function rejectsInvalidSnapshot(value: unknown): void {
    expect(() => decodeSnapshot(value)).toThrow(NativeContractError);
  },
);
test(
  "rejects incomplete running results at compile time and at the bridge",
  rejectsIncompleteRunningResultsAtCompileTimeAndAtBridge,
);

/** Rejects incomplete running results at compile time and at the bridge. */
function rejectsIncompleteRunningResultsAtCompileTimeAndAtBridge(): void {
  // @ts-expect-error Running results must include both applied coordinates.
  const incomplete: NativeRunningSnapshot = { status: "running", latitude: 0 };
  expect(() => decodeSnapshot(incomplete)).toThrow(NativeContractError);
}
test(
  "restricts completed start and stop results",
  restrictsCompletedStartAndStopResults,
);

/** Restricts completed start and stop results. */
function restrictsCompletedStartAndStopResults(): void {
  const running = { status: "running", latitude: 0, longitude: 0 } as const;
  const stopped = { status: "stopped" } as const;
  const error = {
    status: "error",
    code: "CLEANUP_FAILED",
    ownsProviders: true,
  } as const;
  expect(decodeStartResult(running)).toEqual(running);
  expect(decodeStartResult(stopped)).toEqual(stopped);
  expect(decodeStartResult(error)).toEqual(error);
  expect(decodeStopResult(stopped)).toEqual(stopped);
  expect(decodeStopResult(error)).toEqual(error);
  expect(() => decodeStartResult({ ...running, status: "starting" })).toThrow(
    NativeContractError,
  );
  expect(() => decodeStopResult({ ...running, status: "starting" })).toThrow(
    NativeContractError,
  );
  // @ts-expect-error Stop results cannot acknowledge a running simulation.
  const invalidStop: NativeStopResult = running;
  expect(() => decodeStopResult(invalidStop)).toThrow(NativeContractError);
}
