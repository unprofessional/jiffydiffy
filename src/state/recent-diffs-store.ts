// src/state/recent-diffs-store.ts
// Pure (React-free) logic behind the recent-diffs history, so it can be tested
// directly. The React provider in recent-diffs.tsx is a thin wrapper.
import type { DiffResult } from "../types/diff";
import type { CompareOptions } from "../features/diff/compare-options.ts";

export type RecentDiffMeta = {
  id: string;                // uuid-ish (kept for UI keys)
  hash: string;              // deterministic fingerprint of rendered diff
  createdAt: number;         // Date.now()
  aLabel: string;            // e.g., "Before"
  bLabel: string;            // e.g., "After"
  aPreview?: string;         // optional first line / snippet
  bPreview?: string;
  hunksCount: number;        // quick glance
};

export type RecentDiffEntry = {
  meta: RecentDiffMeta;
  result: DiffResult;
  aText?: string;
  bText?: string;
  /** Options the result was produced with. Absent on entries saved before
   *  options existed; read it through normalizeOptions(). */
  options?: CompareOptions;
};

export type NewRecentDiff = {
  result: DiffResult;
  aText?: string;
  bText?: string;
  options?: CompareOptions;
  meta?: Partial<Pick<RecentDiffMeta, "aLabel" | "bLabel" | "aPreview" | "bPreview">>;
};

export const MAX_RECENTS = 5;
// v3: hashes now cover line ops + text (v2 hashes were content-blind).
export const STORAGE_KEY = "diffapp:recent-diffs:v3";

const PREVIEW_LEN = 80;

/** First non-blank line of the text, else first non-blank line of the diff. */
export function derivePreview(txt: string | undefined, result: DiffResult): string | undefined {
  if (txt && txt.trim()) {
    const first = txt.split(/\r?\n/).find((l) => l.trim());
    return first?.slice(0, PREVIEW_LEN);
  }
  for (const h of result?.hunks ?? []) {
    for (const l of h.lines ?? []) {
      if (l.text.trim()) return l.text.slice(0, PREVIEW_LEN);
    }
  }
  return undefined;
}

export function buildEntry(
  entry: NewRecentDiff,
  hash: string,
  id: string,
  now: number,
): RecentDiffEntry {
  const { result, aText, bText, options, meta } = entry;
  return {
    meta: {
      id,
      hash,
      createdAt: now,
      hunksCount: (result?.hunks ?? []).length,
      aLabel: meta?.aLabel ?? "Before",
      bLabel: meta?.bLabel ?? "After",
      aPreview: meta?.aPreview ?? derivePreview(aText, result),
      bPreview: meta?.bPreview ?? derivePreview(bText, result),
    },
    result,
    aText,
    bText,
    ...(options ? { options } : {}),
  };
}

/**
 * Insert at the top, newest first. An entry with the same fingerprint is
 * replaced (not kept as a stale duplicate and not silently dropped), so
 * re-running a diff refreshes its timestamp and stored text.
 */
export function insertRecent(
  prev: RecentDiffEntry[],
  next: RecentDiffEntry,
  max = MAX_RECENTS,
): RecentDiffEntry[] {
  return [next, ...prev.filter((it) => it.meta.hash !== next.meta.hash)].slice(0, max);
}

/** Parse persisted history defensively; anything malformed yields []. */
export function parseStored(raw: string | null): RecentDiffEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e) => e && typeof e === "object" && e.meta && typeof e.meta.hash === "string"
        && e.result && Array.isArray(e.result.hunks),
    );
  } catch {
    return [];
  }
}
