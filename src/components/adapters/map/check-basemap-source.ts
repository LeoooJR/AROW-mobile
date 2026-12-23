import { fetch } from "expo/fetch";

import { isRecord } from "@arow/contract/value-validation";
import { BASEMAP_SOURCE_URL } from "./basemap-config";

export interface BasemapStartupActions {
  readonly onReady: () => void;
  readonly onFailure: () => void;
}

export interface BasemapStartupAttempt {
  readonly check: (signal: AbortSignal) => Promise<void>;
  readonly onRendered: () => void;
}

interface BasemapRequest {
  readonly signal: AbortSignal;
  available: boolean;
}

/** Verify the online tile metadata before an otherwise successful map render is accepted. */
async function checkBasemapSource(signal: AbortSignal): Promise<void> {
  const response = await fetch(BASEMAP_SOURCE_URL, {
    signal,
    headers: { "Cache-Control": "no-cache" },
  });
  if (!response.ok) {
    throw new Error(
      `Basemap metadata request returned HTTP ${response.status}`,
    );
  }
  const source: unknown = await response.json();
  if (
    !isRecord(source) ||
    !Array.isArray(source.tiles) ||
    source.tiles.length === 0 ||
    source.tiles.some(isInvalidTileUrl)
  ) {
    throw new Error(
      "Basemap source metadata must contain at least one tile URL",
    );
  }

  /** Treat the service's tile URL field as untrusted metadata until its type is checked. */
  function isInvalidTileUrl(tile: unknown): boolean {
    return typeof tile !== "string";
  }
}

/** Accept a rendered frame only after its current basemap source passes validation. */
export function createBasemapStartupAttempt({
  onReady,
  onFailure,
}: BasemapStartupActions): BasemapStartupAttempt {
  let request: BasemapRequest | undefined;
  let rendered = false;
  let settled = false;

  return {
    check,
    onRendered,
  };

  /** Replace the current availability request when startup starts again. */
  async function check(signal: AbortSignal): Promise<void> {
    if (settled) return;
    const current: BasemapRequest = { signal, available: false };
    request = current;
    if (signal.aborted) return;

    try {
      await checkBasemapSource(signal);
    } catch {
      if (isActive(current)) {
        settled = true;
        onFailure();
      }
      return;
    }
    if (isActive(current)) {
      current.available = true;
      reportReady();
    }
  }

  /** Ignore a retry's predecessor once its work can no longer settle startup. */
  function isActive(candidate: BasemapRequest): boolean {
    return !settled && request === candidate && !candidate.signal.aborted;
  }

  /** A rendered MapLibre frame alone can contain failed tile requests. */
  function reportReady(): void {
    if (request?.available && rendered && isActive(request)) {
      settled = true;
      onReady();
    }
  }

  /** Record renderer readiness independently of the network request's timing. */
  function onRendered(): void {
    if (settled || request?.signal.aborted) return;
    rendered = true;
    reportReady();
  }
}
