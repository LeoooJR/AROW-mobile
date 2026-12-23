import { fetch } from "expo/fetch";

import { BASEMAP_SOURCE_URL } from "./basemap-config";
import { createBasemapStartupAttempt } from "./check-basemap-source";

jest.mock(
  "expo/fetch",
  /** Expose deterministic network outcomes while startup runs in Jest. */
  function mockFetchModule(): Pick<typeof import("expo/fetch"), "fetch"> {
    return { fetch: jest.fn() };
  },
);
const fetchMock = jest.mocked(fetch);
type Response = Awaited<ReturnType<typeof fetch>>;
const VALID_TILE_METADATA = {
  tiles: ["https://tiles.test/{z}/{x}/{y}.pbf"],
} as const;

/** Provide the network fields that startup uses to distinguish HTTP and metadata failures. */
function response(
  body: unknown = VALID_TILE_METADATA,
  { ok = true }: { readonly ok?: boolean } = {},
): Response {
  return { ok, json: readMetadata } as Response;

  /** Preserve the asynchronous boundary of the native JSON response. */
  async function readMetadata(): Promise<unknown> {
    return body;
  }
}

function setup() {
  const actions = { onReady: jest.fn(), onFailure: jest.fn() };
  const attempt = createBasemapStartupAttempt(actions);
  const controller = new AbortController();
  return { actions, attempt, controller };
}

beforeEach(resetBasemapResponse);

/** Keep one test's pending response from serving another startup attempt. */
function resetBasemapResponse(): void {
  fetchMock.mockReset();
}

test(
  "creating an attempt performs no request",
  creatingAttemptPerformsNoRequest,
);

/** Creating an attempt performs no request. */
function creatingAttemptPerformsNoRequest(): void {
  setup();
  expect(fetchMock).not.toHaveBeenCalled();
}

test(
  "rendering before checking still waits for validated availability",
  renderingBeforeCheckingStillWaitsForValidatedAvailability,
);

/** Rendering before checking still waits for validated availability. */
async function renderingBeforeCheckingStillWaitsForValidatedAvailability(): Promise<void> {
  const pending = Promise.withResolvers<Response>();
  fetchMock.mockReturnValue(pending.promise);
  const { actions, attempt, controller } = setup();
  attempt.onRendered();
  attempt.onRendered();
  const check = attempt.check(controller.signal);
  expect(actions.onReady).not.toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledWith(BASEMAP_SOURCE_URL, {
    signal: controller.signal,
    headers: { "Cache-Control": "no-cache" },
  });
  pending.resolve(response());
  await check;
  attempt.onRendered();
  await attempt.check(controller.signal);
  expect(actions.onReady).toHaveBeenCalledTimes(1);
  expect(actions.onFailure).not.toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
}

test(
  "availability before rendering waits for the first complete render",
  availabilityBeforeRenderingWaitsForFirstCompleteRender,
);

/** Availability before rendering waits for the first complete render. */
async function availabilityBeforeRenderingWaitsForFirstCompleteRender(): Promise<void> {
  fetchMock.mockResolvedValue(response());
  const { actions, attempt, controller } = setup();
  await attempt.check(controller.signal);
  expect(actions.onReady).not.toHaveBeenCalled();
  attempt.onRendered();
  attempt.onRendered();
  expect(actions.onReady).toHaveBeenCalledTimes(1);
}

test.each([
  ["HTTP error", response(undefined, { ok: false })],
  ["missing tiles", response({})],
  ["empty tiles", response({ tiles: [] })],
  ["invalid tiles", response({ tiles: [42] })],
  ["null metadata", response(null)],
])(
  "%s fails once and cannot become ready afterward",

  /** A failed startup attempt must remain terminal even if the native renderer later draws. */
  async function rejectsUnavailableBasemapResponse(
    _label: string,
    result: Response,
  ): Promise<void> {
    fetchMock.mockResolvedValue(result);
    const { actions, attempt, controller } = setup();
    await attempt.check(controller.signal);
    attempt.onRendered();
    await attempt.check(controller.signal);
    expect(actions.onFailure).toHaveBeenCalledTimes(1);
    expect(actions.onReady).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);

test(
  "network failure reports failure rather than rejecting the check",
  networkFailureReportsFailureRatherThanRejectingCheck,
);

/** Network failure reports failure rather than rejecting the check. */
async function networkFailureReportsFailureRatherThanRejectingCheck(): Promise<void> {
  fetchMock.mockRejectedValue(new Error("offline"));
  const { actions, attempt, controller } = setup();
  await expect(attempt.check(controller.signal)).resolves.toBeUndefined();
  expect(actions.onFailure).toHaveBeenCalledTimes(1);
}

test("JSON parsing failure reports failure", jsonParsingFailureReportsFailure);

/** JSON parsing failure reports failure. */
async function jsonParsingFailureReportsFailure(): Promise<void> {
  const result = response();
  jest.spyOn(result, "json").mockRejectedValue(new SyntaxError("invalid JSON"));
  fetchMock.mockResolvedValue(result);
  const { actions, attempt, controller } = setup();
  await attempt.check(controller.signal);
  expect(actions.onFailure).toHaveBeenCalledTimes(1);
  expect(actions.onReady).not.toHaveBeenCalled();
}

test(
  "an already aborted signal starts no request",
  anAlreadyAbortedSignalStartsNoRequest,
);

/** An already aborted signal starts no request. */
async function anAlreadyAbortedSignalStartsNoRequest(): Promise<void> {
  const { actions, attempt, controller } = setup();
  controller.abort();
  attempt.onRendered();
  await attempt.check(controller.signal);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(actions.onReady).not.toHaveBeenCalled();
  expect(actions.onFailure).not.toHaveBeenCalled();
}

test.each(["success", "failure"])(
  "cancellation ignores late request %s and render events",
  discardsCanceledBasemapResult,
);

/** A late result from an abandoned startup cannot settle the active map. */ async function discardsCanceledBasemapResult(
  outcome: string,
): Promise<void> {
  const pending = Promise.withResolvers<Response>();
  fetchMock.mockReturnValue(pending.promise);
  const { actions, attempt, controller } = setup();
  const check = attempt.check(controller.signal);
  controller.abort();
  attempt.onRendered();
  if (outcome === "success") pending.resolve(response());
  else pending.reject(new Error("cancelled"));
  await check;
  expect(actions.onReady).not.toHaveBeenCalled();
  expect(actions.onFailure).not.toHaveBeenCalled();
}

test(
  "cancellation after availability suppresses later rendering",
  cancellationAfterAvailabilitySuppressesLaterRendering,
);

/** Cancellation after availability suppresses later rendering. */
async function cancellationAfterAvailabilitySuppressesLaterRendering(): Promise<void> {
  fetchMock.mockResolvedValue(response());
  const { actions, attempt, controller } = setup();
  await attempt.check(controller.signal);
  controller.abort();
  attempt.onRendered();
  expect(actions.onReady).not.toHaveBeenCalled();
}

test.each(["success", "failure"])(
  "a repeated check ignores superseded %s even with the same signal",
  discardsReplacedRequestWithSharedSignal,
);

/** Request identity must distinguish retries even when they share an abort signal. */ async function discardsReplacedRequestWithSharedSignal(
  outcome: string,
): Promise<void> {
  const old = Promise.withResolvers<Response>();
  const current = Promise.withResolvers<Response>();
  fetchMock
    .mockReturnValueOnce(old.promise)
    .mockReturnValueOnce(current.promise);
  const { actions, attempt, controller } = setup();
  attempt.onRendered();
  const first = attempt.check(controller.signal);
  const second = attempt.check(controller.signal);
  if (outcome === "success") old.resolve(response());
  else old.reject(new Error("old request failed"));
  await first;
  expect(actions.onReady).not.toHaveBeenCalled();
  expect(actions.onFailure).not.toHaveBeenCalled();
  current.resolve(response());
  await second;
  expect(actions.onReady).toHaveBeenCalledTimes(1);
}

test(
  "a replacement check discards earlier availability",
  aReplacementCheckDiscardsEarlierAvailability,
);

/** A replacement check discards earlier availability. */
async function aReplacementCheckDiscardsEarlierAvailability(): Promise<void> {
  const pending = Promise.withResolvers<Response>();
  fetchMock
    .mockResolvedValueOnce(response())
    .mockReturnValueOnce(pending.promise);
  const { actions, attempt, controller } = setup();
  await attempt.check(controller.signal);
  const replacement = attempt.check(controller.signal);
  attempt.onRendered();
  expect(actions.onReady).not.toHaveBeenCalled();
  pending.resolve(response());
  await replacement;
  expect(actions.onReady).toHaveBeenCalledTimes(1);
}

test(
  "a fresh attempt does not inherit rendering or failure from the old one",
  aFreshAttemptDoesNotInheritRenderingOrFailureFromOldOne,
);

/** A fresh attempt does not inherit rendering or failure from the old one. */
async function aFreshAttemptDoesNotInheritRenderingOrFailureFromOldOne(): Promise<void> {
  fetchMock
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(response());
  const first = setup();
  first.attempt.onRendered();
  await first.attempt.check(first.controller.signal);
  const retry = setup();
  await retry.attempt.check(retry.controller.signal);
  first.attempt.onRendered();
  expect(retry.actions.onReady).not.toHaveBeenCalled();
  retry.attempt.onRendered();
  expect(retry.actions.onReady).toHaveBeenCalledTimes(1);
  expect(retry.actions.onFailure).not.toHaveBeenCalled();
}
