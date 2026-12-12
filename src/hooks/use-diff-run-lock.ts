// src/hooks/use-diff-run-lock.ts
// Locks "Run Diff" while the panes still match the last diffed input.
// The lock is *derived* from (current input vs last run), so no caller has to
// remember to mark it dirty on edit, reset, or history open.

import { useCallback, useState } from "react";
import { canonicalize } from "../utils/diff-hash.ts";

export type RunSnapshot = {
  left: string;
  right: string;
  // include options that affect output (algo/mode/ignoreWs/etc.)
  options?: Record<string, unknown>;
};

export function sameRun(a: RunSnapshot | null, b: RunSnapshot): boolean {
  if (!a) return false;
  return a.left === b.left
    && a.right === b.right
    // canonicalize: option key order must not matter
    && JSON.stringify(canonicalize(a.options ?? {})) === JSON.stringify(canonicalize(b.options ?? {}));
}

export function useDiffRunLock(current: RunSnapshot) {
  const [lastRun, setLastRun] = useState<RunSnapshot | null>(null);

  /** Call only after a run that produced a result (failed runs stay retryable). */
  const noteRun = useCallback((snap: RunSnapshot) => setLastRun(snap), []);
  const clearLock = useCallback(() => setLastRun(null), []);

  return { isLocked: sameRun(lastRun, current), noteRun, clearLock };
}
