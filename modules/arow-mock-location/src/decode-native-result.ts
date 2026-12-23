import {
  isLatitude,
  isLongitude,
  isRecord,
} from "@arow/contract/value-validation";
import {
  NATIVE_ERROR_CODES,
  NATIVE_READINESS_ERROR_CODES,
  type NativeErrorCode,
  type NativeReadinessErrorCode,
  type NativeReadiness,
  type NativeSnapshot,
  type NativeStartResult,
  type NativeStopResult,
} from "./native-contracts";

const readinessCodes: ReadonlySet<string> = new Set(
  NATIVE_READINESS_ERROR_CODES,
);
const executionCodes: ReadonlySet<string> = new Set(NATIVE_ERROR_CODES);

export class NativeContractError extends Error {
  /** Identify the native operation with the incompatible response. */
  constructor(operation: string) {
    super(`Invalid mock-location ${operation} response`);
    this.name = "NativeContractError";
  }
}

/** Reject an incompatible native notification response before the UI relies on it. */
export function decodeNotificationVisibility(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new NativeContractError("notification visibility");
  }
  return value;
}
/** Keep unsupported native readiness values outside the typed contract. */
function isReadinessCode(value: unknown): value is NativeReadinessErrorCode {
  return typeof value === "string" && readinessCodes.has(value);
}
/** Keep unsupported native execution errors outside the typed contract. */
function isErrorCode(value: unknown): value is NativeErrorCode {
  return typeof value === "string" && executionCodes.has(value);
}
/** Separate known native prerequisites from malformed readiness results. */
export function decodeReadiness(value: unknown): NativeReadiness {
  if (isRecord(value)) {
    if (value.ready === true) return { ready: true };
    if (value.ready === false && isReadinessCode(value.code)) {
      return { ready: false, code: value.code };
    }
  }
  throw new NativeContractError("readiness");
}
/** Use only native state with validated coordinates and provider ownership. */
export function decodeSnapshot(value: unknown): NativeSnapshot {
  if (!isRecord(value)) throw new NativeContractError("snapshot");
  switch (value.status) {
    case "stopped":
      return { status: "stopped" };
    case "starting":
    case "running":
      if (isLatitude(value.latitude) && isLongitude(value.longitude)) {
        return {
          status: value.status,
          latitude: value.latitude,
          longitude: value.longitude,
        };
      }
      break;
    case "error":
      if (isErrorCode(value.code) && typeof value.ownsProviders === "boolean") {
        return {
          status: "error",
          code: value.code,
          ownsProviders: value.ownsProviders,
        };
      }
  }
  throw new NativeContractError("snapshot");
}
/** Reject a provisional startup state when the caller expects an applied or terminal result. */
export function decodeStartResult(value: unknown): NativeStartResult {
  const snapshot = decodeSnapshot(value);
  if (snapshot.status === "starting") throw new NativeContractError("start");
  return snapshot;
}
/** Reject active native states when the caller expects cleanup completion. */
export function decodeStopResult(value: unknown): NativeStopResult {
  const snapshot = decodeSnapshot(value);
  if (snapshot.status === "starting" || snapshot.status === "running") {
    throw new NativeContractError("stop");
  }
  return snapshot;
}
