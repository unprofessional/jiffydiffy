// Ghost preview band geometry (src/features/diff/ghost-bands.ts)
// Run: npm test   — or: node --test tests/ghost-bands.test.ts
//
// Regression guards for the two real defects measured on develop during
// the v1.2.0 mac smoke review (2026-12-12): bands sat padY too high, and
// a hunk ending on the last line lost its final row to the to+1 clamp.
// Range shape mirrors DiffView: inclusive line indices.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ghostBand,
  hunkGhostRanges,
  type BandMetrics,
} from "../src/features/diff/ghost-bands.ts";

const m = (over: Partial<BandMetrics> = {}): BandMetrics => ({
  rowPx: 20,
  padY: 6,
  offsets: [0, 20, 40, 60, 80, 100, 120, 140, 160],
  lineHeights: [20, 20, 20, 20, 20, 20, 20, 20],
  lineCount: 8,
  ...over,
});

describe("ghostBand", () => {
  it("covers a DiffView-shaped hunk (lines 4-8) with padding applied", () => {
    // DiffView: { from: a_start - 1, to: a_start - 1 + (a_lines - 1) }
    const band = ghostBand({ from: 3, to: 7 }, m());
    assert.deepEqual(band, { top: 6 + 60, height: 100 });
  });

  it("keeps the final row when the hunk ends at EOF", () => {
    const band = ghostBand(
      { from: 2, to: 2 },
      m({
        offsets: [0, 20, 40, 60],
        lineHeights: [20, 20, 20],
        lineCount: 3,
      }),
    );
    assert.deepEqual(band, { top: 46, height: 20 });
  });

  it("includes wrapped height of the last line in the band", () => {
    const band = ghostBand(
      { from: 2, to: 2 },
      m({
        offsets: [0, 20, 40, 80],
        lineHeights: [20, 20, 40],
        lineCount: 3,
      }),
    );
    assert.deepEqual(band, { top: 46, height: 40 });
  });

  it("ends at the real row edge when the gutter stretches the last line", () => {
    // short document: gutter fills the pane, so its last entry is 300px
    // while the real last line is one row. offsets come from the gutter.
    const band = ghostBand(
      { from: 2, to: 2 },
      m({
        offsets: [0, 20, 40, 340],
        lineHeights: [20, 20, 20],
        lineCount: 3,
      }),
    );
    assert.deepEqual(band, { top: 46, height: 20 });
  });

  it("clamps out-of-bounds line indices", () => {
    const band = ghostBand(
      { from: -2, to: 99 },
      m({
        offsets: [0, 20, 40, 60],
        lineHeights: [20, 20, 20],
        lineCount: 3,
      }),
    );
    assert.deepEqual(band, { top: 6, height: 60 });
  });

  it("returns null for inverted ranges and empty buffers", () => {
    assert.equal(ghostBand({ from: 2, to: 1 }, m()), null);
    assert.equal(ghostBand({ from: 0, to: 0 }, m({ lineCount: 0 })), null);
  });
});

describe("change line ranges", () => {
  it("should convert 1-based starts and counts to inclusive 0-based ranges", () => {
    assert.deepEqual(hunkGhostRanges({ a_start: 8, a_lines: 3, b_start: 8, b_lines: 4 }),
      { a: { from: 7, to: 9 }, b: { from: 7, to: 10 } });
  });

  it("should give no range for an empty side", () => {
    assert.deepEqual(hunkGhostRanges({ a_start: 3, a_lines: 0, b_start: 4, b_lines: 2 }),
      { a: null, b: { from: 3, to: 4 } });
  });
});
