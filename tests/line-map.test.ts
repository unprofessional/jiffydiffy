// BDD scenarios: scroll-sync line mapping (src/features/diff/line-map.ts)
// Run: npm test   — or: node --test tests/line-map.test.ts   (Node >= 22.18)
//
// EXPECTED FAILURES on current source: 1 of 7, documenting defect 3 from
// docs/diff-logic-review-20261211.md — invertMap swaps insert/delete ops but
// keeps line order, producing a non-canonical flipped hunk; a mid-file
// replaced B line maps to A-line+1 instead of the replaced line. The passing
// end-of-file case shows why the bug hid: clamping masks it at file end.
// Regression seed: flips green when defect 3 is fixed.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildLineMapAtoB, invertMap,
} from "../src/features/diff/line-map.ts";

type Line = { op: "equal" | "delete" | "insert"; text: string };
type Hunk = {
  a_start: number; a_lines: number; b_start: number; b_lines: number; lines: Line[];
};
const diff = (hunks: Hunk[]) => ({ hunks });

// A = [x, y, w]  B = [x, z, w] — y replaced by z, mid-file.
// Engine (similar) emits delete-before-insert within a replace.
const midReplace = diff([{
  a_start: 1, a_lines: 3, b_start: 1, b_lines: 3,
  lines: [
    { op: "equal", text: "x" },
    { op: "delete", text: "y" },
    { op: "insert", text: "z" },
    { op: "equal", text: "w" },
  ],
}]);

// A = [x, y]  B = [x, z] — replace at end of file (clamp territory).
const endReplace = diff([{
  a_start: 1, a_lines: 2, b_start: 1, b_lines: 2,
  lines: [
    { op: "equal", text: "x" },
    { op: "delete", text: "y" },
    { op: "insert", text: "z" },
  ],
}]);

// A = [X, a, b, c]  B = [X, a, B2, b, c] — pure insert, cumulative delta.
const pureInsert = diff([{
  a_start: 3, a_lines: 2, b_start: 4, b_lines: 3,
  lines: [
    { op: "equal", text: "b" },
    { op: "insert", text: "B2" },
    { op: "equal", text: "c" },
  ],
}]);

describe("forward line map (A -> B)", () => {
  it("should map every equal line onto its own position in B", () => {
    const map = buildLineMapAtoB(pureInsert as any, 4, 5);
    assert.equal(map(0), 0, "X maps to itself");
    assert.equal(map(1), 1, "a maps to itself");
    assert.equal(map(2), 3, "b maps past the inserted B2");
    assert.equal(map(3), 4, "c maps past the inserted B2");
  });

  it("should apply cumulative deltas across the inserted region", () => {
    const map = buildLineMapAtoB(pureInsert as any, 4, 5);
    assert.equal(map(3) - 3, 1, "delta of +1 persists after the insert");
  });

  it("should be the identity, clamped to B, for a null diff", () => {
    const map = buildLineMapAtoB(null, 5, 3);
    assert.equal(map(0), 0);
    assert.equal(map(2), 2);
    assert.equal(map(4), 2, "beyond B length clamps");
    assert.equal(map(99), 2);
  });
});

describe("inverted line map (B -> A)", () => {
  it("should round-trip every equal line: invert(forward(i)) === i", () => {
    const fwd = buildLineMapAtoB(pureInsert as any, 4, 5);
    const inv = invertMap(pureInsert as any, 4, 5);
    for (const aIdx of [0, 1, 2, 3]) {
      assert.equal(inv(fwd(aIdx)), aIdx, `equal line at A index ${aIdx} must round-trip`);
    }
  });

  it("should map a mid-file replaced B line back onto the line it replaced", () => {
    const inv = invertMap(midReplace as any, 3, 3);
    assert.equal(inv(1), 1, "defect 3: B line 1 (z, replacing y) must map back to A line 1 (y)");
  });

  it("should map trailing context after a mid-file replacement", () => {
    const inv = invertMap(midReplace as any, 3, 3);
    assert.equal(inv(2), 2, "w maps to itself");
  });

  it("should be clamp-correct for replacements at end of file", () => {
    const inv = invertMap(endReplace as any, 2, 2);
    assert.equal(inv(1), 1, "clamping masks the ordering bug at file end — this is why defect 3 hid");
  });
});
