// Ghost preview band geometry for the editor overlay.
// Ghost ranges are INCLUSIVE LINE INDICES as emitted by DiffView
// ({ from: a_start - 1, to: a_start - 1 + (a_lines - 1) }).
// Bands span the whole hunk by design; this util only fixes the pixel
// geometry: content padding offset, and a bottom edge that does not
// clamp away the final row when a hunk ends at EOF.

export type GhostRange = { from: number; to: number };

export type GhostBand = { top: number; height: number };

export type BandMetrics = {
  rowPx: number;
  padY: number;
  /** offsets[i] = pixel top of logical line i, content-relative */
  offsets: number[];
  /** unstretched per-line heights (rows * rowPx); the gutter's last-line
   *  scrollHeight fill must NOT leak into band bottoms */
  lineHeights: number[];
  lineCount: number;
};

export function ghostBand(range: GhostRange, m: BandMetrics): GhostBand | null {
  if (m.lineCount <= 0) return null;
  const last = m.lineCount - 1;
  const from = Math.max(0, Math.min(range.from, last));
  const to = Math.max(0, Math.min(range.to, last));
  if (to < from) return null;
  const top = m.padY + (m.offsets[from] ?? 0);
  const bottom = m.padY + (m.offsets[to] ?? 0) + (m.lineHeights[to] ?? m.rowPx);
  return { top, height: Math.max(0, bottom - top) };
}

/** A change's editor line ranges (inclusive, 0-based), null for an empty side. */
export function hunkGhostRanges(h: {
  a_start: number; a_lines: number; b_start: number; b_lines: number;
}): { a: GhostRange | null; b: GhostRange | null } {
  return {
    a: h.a_lines > 0 ? { from: h.a_start - 1, to: h.a_start - 1 + (h.a_lines - 1) } : null,
    b: h.b_lines > 0 ? { from: h.b_start - 1, to: h.b_start - 1 + (h.b_lines - 1) } : null,
  };
}
