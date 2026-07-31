import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Runs an async loader and tracks { data, loading, error }.
 * `deps` behaves like a useEffect dependency list; `reload()` refetches.
 * Out-of-order responses are discarded so fast filter changes cannot flicker.
 */
export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const runId = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- caller owns the dep list
  const run = useCallback(loader, deps);

  const execute = useCallback(async () => {
    const id = ++runId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await run();
      if (id === runId.current) setState({ data, loading: false, error: null });
    } catch (err) {
      if (id === runId.current) setState({ data: null, loading: false, error: err.message });
    }
  }, [run]);

  useEffect(() => {
    execute();
  }, [execute]);

  return { ...state, reload: execute };
}
