import { useCallback, useEffect, useRef, useState } from "react";

type LookupState<T> =
  | { readonly status: "loading" | "error" }
  | { readonly status: "ready"; readonly data: T };

interface SelectionLookupResult<T> {
  readonly state: LookupState<T>;
  readonly run: (onReady: (data: T) => void) => void;
}

/** Keep data and retry actions tied to the currently selected railway feature. */
export function useSelectionLookup<Id extends { readonly value: string }, T>(
  id: Id | undefined,
  find: (id: Id) => Promise<T>,
  onFailure: () => void,
): SelectionLookupResult<T> {
  const [result, setResult] = useState<{
    readonly id: string;
    readonly state: LookupState<T>;
  }>();
  const pending = useRef<object | undefined>(undefined);
  const load = useCallback(
    /** Ignore superseded results so an earlier selection cannot navigate the current one. */
    async function loadSelection(onReady?: (data: T) => void): Promise<void> {
      if (id === undefined || pending.current !== undefined) return;
      const request = {};
      pending.current = request;
      setResult({ id: id.value, state: { status: "loading" } });
      try {
        const data = await find(id);
        if (pending.current !== request) return;
        setResult({ id: id.value, state: { status: "ready", data } });
        onReady?.(data);
      } catch {
        if (pending.current !== request) return;
        setResult({ id: id.value, state: { status: "error" } });
        onFailure();
      } finally {
        if (pending.current === request) pending.current = undefined;
      }
    },
    [id, find, onFailure],
  );

  useEffect(
    /** Defer the initial request so a cleanup before the first microtask can cancel it. */
    function scheduleLookup(): () => void {
      let active = true;
      const operation = pending;
      queueMicrotask(loadIfSelected);
      return cancelLookup;

      /** Start only if this selection survived effect cleanup. */
      function loadIfSelected(): void {
        if (active) void load();
      }

      /** Invalidate pending results when selection or lookup dependencies change. */
      function cancelLookup(): void {
        active = false;
        operation.current = undefined;
      }
    },
    [load],
  );

  const state: LookupState<T> =
    id !== undefined && result?.id === id.value
      ? result.state
      : { status: "loading" };
  return { state, run };

  /** Reuse ready data and let a navigation action retry a failed lookup once. */
  function run(onReady: (data: T) => void): void {
    if (pending.current !== undefined) return;
    if (state.status === "error") void load(onReady);
    else if (state.status === "ready") onReady(state.data);
  }
}
