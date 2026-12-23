import { waitForMockCalls } from "@/tests/wait-for-mock-calls";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { Milestone } from "@arow/contract/domain/milestone";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import type { MilestoneNeighbours } from "@arow/contract/domain/milestone-neighbours";
import { useMilestoneNeighbours } from "./use-milestone-neighbours";

const point = (km: number) =>
  new Milestone({
    id: new MilestoneId(new RailwaySectionId("893000", 1), km * 1000),
    label: `${km}+000`,
    coordinates: { latitude: 45, longitude: 4 },
  });
const current = point(509),
  previous = point(508),
  next = point(510);
const neighbours = {
  previous,
  current,
  next,
  positionInSection: 10,
  total: 12,
};

test(
  "loads once, navigates once despite rapid presses, and reloads for the next selection",
  loadsOnceNavigatesOnceDespiteRapidPressesAndReloadsForNextSelection,
);

/** Loads once, navigates once despite rapid presses, and reloads for the next selection. */
async function loadsOnceNavigatesOnceDespiteRapidPressesAndReloadsForNextSelection(): Promise<void> {
  const find = jest.fn().mockResolvedValue(neighbours),
    navigate = jest.fn(),
    fail = jest.fn();
  const { result, rerender } = await renderHook(
    ({ selected }: { selected: Milestone }) =>
      useMilestoneNeighbours(selected, find, navigate, fail),
    { initialProps: { selected: current } },
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(find).toHaveBeenCalledWith(current.id);
  await act(async () => {
    result.current.onNext?.();
    result.current.onPrevious?.();
    result.current.onNext?.();
  });
  expect(navigate.mock.calls).toEqual([[next]]);
  await rerender({ selected: next });
  await waitForMockCalls(find, 2);
}

test(
  "failure retries the requested direction without overlapping lookups",
  failureRetriesRequestedDirectionWithoutOverlappingLookups,
);

/** Failure retries the requested direction without overlapping lookups. */
async function failureRetriesRequestedDirectionWithoutOverlappingLookups(): Promise<void> {
  const { promise: pendingNeighbours, resolve: finish } =
    Promise.withResolvers<MilestoneNeighbours>();
  const find = jest
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockReturnValueOnce(pendingNeighbours);
  const navigate = jest.fn(),
    fail = jest.fn();
  const { result } = await renderHook(() =>
    useMilestoneNeighbours(current, find, navigate, fail),
  );
  await waitFor(() => expect(result.current.retryable).toBe(true));
  expect(fail).toHaveBeenCalledTimes(1);
  await act(async () => {
    result.current.onPrevious?.();
    result.current.onNext?.();
  });
  expect(find).toHaveBeenCalledTimes(2);
  expect(result.current.loading).toBe(true);
  await act(async () => finish(neighbours));
  expect(navigate.mock.calls).toEqual([[previous]]);
}

test.each(["replacement", "closure", "layer hiding", "map-only", "unmount"])(
  "ignores late retry results after %s",
  discardsObsoleteNeighbourRetry,
);

/** A retry tied to a previous milestone cannot move the current selection. */ async function discardsObsoleteNeighbourRetry(
  action: string,
): Promise<void> {
  const { promise: pendingNeighbours, resolve: finish } =
    Promise.withResolvers<MilestoneNeighbours>();
  const find = jest
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockReturnValueOnce(pendingNeighbours)
    .mockResolvedValue(undefined);
  const navigate = jest.fn(),
    fail = jest.fn();
  const { result, rerender, unmount } = await renderHook(
    ({ selected }: { selected: Milestone | undefined }) =>
      useMilestoneNeighbours(selected, find, navigate, fail),
    { initialProps: { selected: current as Milestone | undefined } },
  );
  await waitFor(() => expect(result.current.retryable).toBe(true));
  await act(async () => result.current.onNext?.());
  if (action === "unmount") await unmount();
  else
    await rerender({ selected: action === "replacement" ? next : undefined });
  await act(async () => finish(neighbours));
  expect(navigate).not.toHaveBeenCalled();
  expect(fail).toHaveBeenCalledTimes(1);
}

test(
  "unavailable results and missing directions never navigate or announce errors",
  unavailableResultsAndMissingDirectionsNeverNavigateOrAnnounceErrors,
);

/** Unavailable results and missing directions never navigate or announce errors. */
async function unavailableResultsAndMissingDirectionsNeverNavigateOrAnnounceErrors(): Promise<void> {
  const find = jest.fn().mockResolvedValue(undefined),
    navigate = jest.fn(),
    fail = jest.fn();
  const { result } = await renderHook(() =>
    useMilestoneNeighbours(current, find, navigate, fail),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  await act(async () => {
    result.current.onNext?.();
    result.current.onPrevious?.();
  });
  expect(result.current.neighbours).toBeUndefined();
  expect(navigate).not.toHaveBeenCalled();
  expect(fail).not.toHaveBeenCalled();
}
