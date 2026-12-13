// src/features/diff/align-side-by-side.ts
// Single source of truth for pairing a hunk's lines into side-by-side rows.
// Used by DiffView (rendering) and the Writer stats (word counts).
import type { Hunk, Line } from "../../types/diff";

export type Row = {
  left?:  { text: string; op: "equal" | "delete"; ln: number };
  right?: { text: string; op: "equal" | "insert";  ln: number };
};

export type AlignedHunk = {
  a_start: number;
  b_start: number;
  rows: Row[];
};

/**
 * Pair left/right changes within a hunk so each row is aligned like GitHub:
 * equal lines pair 1:1; within a change block (a maximal run of deletes and
 * inserts, in any order) the k-th delete pairs with the k-th insert and the
 * surplus on the longer side gets a blank opposite cell.
 */
export function alignHunk(h: Hunk): AlignedHunk {
  const rows: Row[] = [];
  const lines: Line[] = h.lines;
  let aLn = h.a_start; // 1-based
  let bLn = h.b_start;
  let i = 0;

  while (i < lines.length) {
    if (lines[i].op === "equal") {
      const { text, b_text } = lines[i];
      rows.push({
        left:  { text, op: "equal", ln: aLn++ },
        right: { text: b_text ?? text, op: "equal", ln: bLn++ },
      });
      i++;
      continue;
    }

    const dels: Line[] = [];
    const ins: Line[] = [];
    while (i < lines.length && lines[i].op !== "equal") {
      (lines[i].op === "delete" ? dels : ins).push(lines[i]);
      i++;
    }
    const n = Math.max(dels.length, ins.length);
    for (let k = 0; k < n; k++) {
      const row: Row = {};
      if (dels[k]) row.left  = { text: dels[k].text, op: "delete", ln: aLn++ };
      if (ins[k])  row.right = { text: ins[k].text,  op: "insert", ln: bLn++ };
      rows.push(row);
    }
  }

  return { a_start: h.a_start, b_start: h.b_start, rows };
}

/** Convenience: align *all* hunks in a result. */
export function alignAllHunks(diff: { hunks: Hunk[] } | null): AlignedHunk[] {
  if (!diff) return [];
  return diff.hunks.map(alignHunk);
}
