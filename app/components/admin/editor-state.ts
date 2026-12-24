import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";

/** Editor state for one record, compared with what was loaded to know if there is anything to save. */
export function useDraft<T extends object>(initial: T) {
  const [draft, setDraft] = useState(initial);
  const [saved] = useState(() => JSON.stringify(initial));
  const set = <K extends keyof T>(key: K, value: T[K]) => setDraft((current) => ({ ...current, [key]: value }));
  return { draft, setDraft, set, dirty: JSON.stringify(draft) !== saved };
}

/**
 * Stops unsaved work being lost on navigation or reload. `busy` is true while
 * the page's own save, duplicate or delete is redirecting. Set `tabs` when
 * the page's tabs or filters live in the address and switching them loses work.
 */
export function useUnsavedGuard(dirty: boolean, busy = false, tabs = false) {
  const state = useRef({ dirty, busy });
  state.current = { dirty, busy };
  const blocker = useBlocker(
    ({ currentLocation: from, nextLocation: to }) =>
      state.current.dirty &&
      !state.current.busy &&
      (from.pathname !== to.pathname || (tabs && from.search !== to.search)),
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return blocker;
}
