// Ghost preview segment mapping (src/features/diff/ghost-segments.ts)
// Run: npm test   — or: node --test tests/ghost-segments.test.ts
//
// Regression guard for the mac-smoke defect (2026-12-12): ghost ranges are
// character offsets but the overlay indexed the per-LINE pixel table with
// them, and drew full-width bands. Segments must hug words in pixel space.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ghostSegments,
  type GhostMetrics,
} from "../src/features/diff/ghost-segments.ts";

const m = (over: Partial<GhostMetrics> = {}): GhostMetrics => ({
  charPx: 8,
  rowPx: 20,
  padX: 12,
  padY: 8,
  offsets: [0, 20, 40],
  gutterHeights: [20, 20, 20],
  ...over,
});

describe("ghostSegments", () => {
  it("hugs a single word with padding-aware pixel math", () => {
    const segs = ghostSegments(
      ["the quick brown fox"],
      { from: 10, to: 15 },
      m(),
    );
    assert.deepEqual(segs, [
      { top: 8, left: 12 + 10 * 8, width: 5 * 8, height: 20 },
    ]);
  });

  it("splits a cross-line range into per-line segments", () => {
    const lines = ["abc def", "ghi jkl"];
    // chars: a0 b1 c2 ' '3 d4 e5 f6 \n7 g8 h9 i10 ' '11 j12 k13 l14
    const segs = ghostSegments(lines, { from: 4, to: 11 }, m());
    assert.deepEqual(segs, [
      { top: 8, left: 12 + 4 * 8, width: 3 * 8, height: 20 },
      { top: 28, left: 12, width: 3 * 8, height: 20 },
    ]);
  });

  it("falls back to a full-width band on soft-wrapped lines", () => {
    const segs = ghostSegments(
      ["a very long line that wraps"],
      { from: 2, to: 6 },
      m({ gutterHeights: [40], offsets: [0, 40] }),
    );
    assert.deepEqual(segs, [{ top: 8, left: 12, width: null, height: 40 }]);
  });

  it("clamps out-of-bounds ranges to the buffer", () => {
    const segs = ghostSegments(["abc"], { from: -5, to: 999 }, m());
    assert.deepEqual(segs, [{ top: 8, left: 12, width: 3 * 8, height: 20 }]);
  });

  it("returns nothing for empty or inverted ranges", () => {
    assert.deepEqual(ghostSegments(["abc"], { from: 2, to: 2 }, m()), []);
    assert.deepEqual(ghostSegments(["abc"], { from: 3, to: 1 }, m()), []);
  });

  it("skips zero-width intersections on empty lines", () => {
    const segs = ghostSegments(["ab", "", "cd"], { from: 2, to: 5 }, m());
    // chars 2,3 are newlines; char 4 = 'c' on line 2
    assert.deepEqual(segs, [{ top: 48, left: 12, width: 8, height: 20 }]);
  });
});
