// src/features/diff/stats.ts
// Summary numbers shown in the top bar. Pure, so they can be tested directly.
import type { DiffResult } from "../../types/diff";
import { wordDiff, type WordDiffOptions } from "../../utils/word-diff.ts";
import { alignHunk } from "./align-side-by-side.ts";

export type Stats = {
  added: number;
  removed: number;
  unchanged: number;
  total: number;
  similarityPct: number; // 0..100
};

const EMPTY: Stats = { added: 0, removed: 0, unchanged: 0, total: 0, similarityPct: 0 };

function finish(added: number, removed: number, unchanged: number): Stats {
  const total = added + removed + unchanged;
  const similarityPct = total === 0 ? 100 : Math.round((unchanged / total) * 100);
  return { added, removed, unchanged, total, similarityPct };
}

/**
 * Lines in a text, counted the way the engine splits it: a final newline does
 * not start an extra line, and the empty string has none.
 */
export function countLines(s: string): number {
  if (s === "") return 0;
  const n = s.split("\n").length;
  return s.endsWith("\n") ? n - 1 : n;
}

/**
 * Line counts. With `aText` (the Before text that was compared), "unchanged"
 * covers the whole text: every Before line that was not removed. Without it
 * (old history entries) only the context lines inside changes are known.
 */
export function computeCoderStats(diff: DiffResult | null, aText?: string): Stats {
  if (!diff) return EMPTY;
  let added = 0, removed = 0, unchanged = 0;
  for (const h of diff.hunks ?? []) {
    for (const line of h.lines ?? []) {
      if (line.op === "insert") added++;
      else if (line.op === "delete") removed++;
      else unchanged++;
    }
  }
  if (aText !== undefined) unchanged = Math.max(0, countLines(aText) - removed);
  return finish(added, removed, unchanged);
}

/** Letter/number clusters (with inner apostrophes) count as words. */
export function countWords(s: string): number {
  const m = s.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu);
  return m ? m.length : 0;
}

/**
 * Word counts. Replaced lines are paired exactly as the side-by-side view
 * pairs them and compared with the word diff; every count is in words (not
 * whitespace tokens), so the three numbers share one unit. `opts` are the
 * Compare options the result was made with, so words match as they did
 * there. With `aText`, "unchanged" covers the whole Before text, as in
 * computeCoderStats.
 */
export function computeWriterStats(
  diff: DiffResult | null,
  aText?: string,
  opts: WordDiffOptions = {},
): Stats {
  if (!diff) return EMPTY;
  let added = 0, removed = 0, unchanged = 0;
  for (const h of diff.hunks ?? []) {
    for (const { left, right } of alignHunk(h).rows) {
      if (left?.op === "equal") {
        unchanged += countWords(left.text);
      } else if (left && right) {
        const { aTokens, bTokens } = wordDiff(left.text, right.text, opts);
        for (const t of aTokens) {
          if (t.del) removed += countWords(t.t); else unchanged += countWords(t.t);
        }
        for (const t of bTokens) if (t.ins) added += countWords(t.t);
      } else if (left) {
        removed += countWords(left.text);
      } else if (right) {
        added += countWords(right.text);
      }
    }
  }
  if (aText !== undefined) unchanged = Math.max(0, countWords(aText) - removed);
  return finish(added, removed, unchanged);
}
