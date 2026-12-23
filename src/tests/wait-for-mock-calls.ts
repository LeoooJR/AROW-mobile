import { waitFor } from "@testing-library/react-native";

interface RecordedMock {
  readonly mock: { readonly calls: readonly (readonly unknown[])[] };
}

/** Wait for an asynchronous operation to reach the expected mock call count. */
export async function waitForMockCalls(
  mock: RecordedMock,
  expectedCount: number,
): Promise<void> {
  await waitFor(assertCallCount);

  /** Retry the same assertion while the owner completes its asynchronous work. */
  function assertCallCount(): void {
    expect(mock).toHaveBeenCalledTimes(expectedCount);
  }
}
