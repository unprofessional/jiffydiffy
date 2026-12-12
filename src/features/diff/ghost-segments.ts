// Word-snug ghost preview segments for the editor overlay.
// Ghost ranges are CHARACTER offsets into the whole buffer; the overlay
// needs pixel rectangles. Maps each intersected logical line to a segment
// using monospace char width, with a full-width band fallback for lines
// that soft-wrap (a single rectangle can't hug a word across visual rows).

export type GhostRange = { from: number; to: number };

export type GhostSegment = {
  top: number;
  left: number;
  /** null = full-width band (wrapped-line fallback); renderer mirrors left as right */
  width: number | null;
  height: number;
};

export type GhostMetrics = {
  charPx: number;
  rowPx: number;
  padX: number;
  padY: number;
  /** offsets[i] = pixel top of logical line i, content-relative */
  offsets: number[];
  /** visual (wrapped) height per logical line */
  gutterHeights: number[];
};

export function ghostSegments(
  lines: string[],
  range: GhostRange,
  m: GhostMetrics,
): GhostSegment[] {
  const total = lines.reduce((n, l) => n + l.length + 1, 0);
  const from = Math.max(0, Math.min(range.from, total));
  const to = Math.max(from, Math.min(range.to, total));
  if (to <= from) return [];

  const out: GhostSegment[] = [];
  let lineStart = 0;
  for (let i = 0; i < lines.length; i++) {
    const lineEnd = lineStart + lines[i].length;
    const s = Math.max(from, lineStart);
    const e = Math.min(to, lineEnd);
    if (e > s) {
      const visualH = m.gutterHeights[i] ?? m.rowPx;
      const top = m.padY + (m.offsets[i] ?? 0);
      if (visualH > m.rowPx + 0.5) {
        out.push({ top, left: m.padX, width: null, height: visualH });
      } else {
        out.push({
          top,
          left: m.padX + (s - lineStart) * m.charPx,
          width: (e - s) * m.charPx,
          height: m.rowPx,
        });
      }
    }
    lineStart = lineEnd + 1;
    if (lineStart >= to) break;
  }
  return out;
}
