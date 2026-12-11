import type { DiffResult, Line } from "../../types/diff";

/**
 * Build a line-map from A→B (0-based) for scroll sync.
 *
 * Equal lines map to their counterpart. Within a change block (a maximal run
 * of delete/insert lines, in either order) the k-th deleted line maps to the
 * k-th inserted line — the same row pairing the side-by-side view uses — and
 * surplus deletes snap to the last replacement line, or to the next B line when
 * the block is a pure deletion.
 */
export function buildLineMapAtoB(diff: DiffResult | null, aTotal: number, bTotal: number) {
  const clamp = (i: number, max: number) => Math.max(0, Math.min(max - 1, i));
  const map = new Array<number>(Math.max(0, aTotal));
  for (let i = 0; i < aTotal; i++) map[i] = clamp(i, bTotal);
  const lookup = (i: number) => (aTotal > 0 ? map[clamp(i, aTotal)] : 0);

  if (!diff) return lookup;

  // Writes are bounds-checked: a diff can be stale relative to edited text.
  const set = (a: number, b: number) => { if (a >= 0 && a < aTotal) map[a] = clamp(b, bTotal); };

  let aIdx = 0;
  let bIdx = 0;
  const hunks = diff.hunks.slice().sort((x, y) => x.a_start - y.a_start);

  for (const h of hunks) {
    const aStart = Math.max(0, h.a_start - 1);
    const bStart = Math.max(0, h.b_start - 1);

    // pre-hunk equal region
    const delta = bIdx - aIdx;
    for (let i = aIdx; i < aStart; i++) set(i, i + delta);

    aIdx = aStart;
    bIdx = bStart;
    const lines: Line[] = h.lines;
    let i = 0;
    while (i < lines.length) {
      if (lines[i].op === "equal") {
        set(aIdx, bIdx);
        aIdx++; bIdx++; i++;
        continue;
      }
      let dels = 0, ins = 0;
      while (i < lines.length && lines[i].op !== "equal") {
        if (lines[i].op === "delete") dels++; else ins++;
        i++;
      }
      for (let k = 0; k < dels; k++) set(aIdx + k, bIdx + (ins > 0 ? Math.min(k, ins - 1) : 0));
      aIdx += dels;
      bIdx += ins;
    }
  }

  // tail
  const tailDelta = bIdx - aIdx;
  for (let i = aIdx; i < aTotal; i++) set(i, i + tailDelta);

  return lookup;
}

/** Build the inverse mapping B→A by swapping hunk sides. */
export function invertMap(diff: DiffResult | null, aTotal: number, bTotal: number) {
  if (!diff) return buildLineMapAtoB(null, bTotal, aTotal);
  const flipped: DiffResult = {
    ...diff,
    hunks: diff.hunks.map(h => ({
      a_start: h.b_start,
      a_lines: h.b_lines,
      b_start: h.a_start,
      b_lines: h.a_lines,
      lines: h.lines.map(ln =>
        ln.op === "insert" ? { ...ln, op: "delete" as const }
      : ln.op === "delete" ? { ...ln, op: "insert" as const }
      : ln),
    })),
  };
  return buildLineMapAtoB(flipped, bTotal, aTotal);
}
