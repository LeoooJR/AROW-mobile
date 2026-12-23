import { act } from "@testing-library/react-native";

/** Advance the test clock and flush React updates triggered by elapsed time. */
export async function advanceReactTimers(milliseconds: number): Promise<void> {
  await act(flushElapsedUpdates);

  /** Run expired callbacks within React's asynchronous update boundary. */
  async function flushElapsedUpdates(): Promise<void> {
    jest.advanceTimersByTime(milliseconds);
  }
}
