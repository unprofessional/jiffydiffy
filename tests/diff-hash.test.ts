// BDD scenarios: diff fingerprint (src/utils/diff-hash.ts)
// Run: npm test   — or: node --test tests/diff-hash.test.ts   (Node >= 22.18;
// on 22.6–22.17 add --experimental-strip-types)
//
// EXPECTED FAILURES on current source: 2 of 4, both documenting defect 1 from
// docs/diff-logic-review-20261211.md — stableSerialize hashes ln.t / ln.s,
// fields that do not exist on the Rust wire format ({op, text}), so line
// content and ops are invisible to the fingerprint. These tests are the
// regression seeds: they must flip green when defect 1 is fixed.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { makeDiffHash } from "../src/utils/diff-hash.ts";

type Line = { op: "equal" | "delete" | "insert"; text: string };
type Hunk = {
  a_start: number; a_lines: number; b_start: number; b_lines: number; lines: Line[];
};
const diff = (hunks: Hunk[]) => ({ hunks });

// Same hunk shape (headers), different line content.
const diffContentA = diff([{
  a_start: 1, a_lines: 2, b_start: 1, b_lines: 2,
  lines: [
    { op: "equal", text: "let x = 1;" },
    { op: "delete", text: "let y = 2;" },
    { op: "insert", text: "let y = 3;" },
  ],
}]);
const diffContentB = diff([{
  a_start: 1, a_lines: 2, b_start: 1, b_lines: 2,
  lines: [
    { op: "equal", text: "let x = 1;" },
    { op: "delete", text: "TOTALLY DIFFERENT CODE;" },
    { op: "insert", text: "and MORE DIFFERENT CODE;" },
  ],
}]);

// Same hunk shape, same text, ops in a different order.
const diffOpOrderA = diff([{
  a_start: 1, a_lines: 2, b_start: 1, b_lines: 2,
  lines: [
    { op: "equal", text: "x" },
    { op: "delete", text: "y" },
    { op: "insert", text: "z" },
  ],
}]);
const diffOpOrderB = diff([{
  a_start: 1, a_lines: 2, b_start: 1, b_lines: 2,
  lines: [
    { op: "equal", text: "x" },
    { op: "insert", text: "z" },
    { op: "delete", text: "y" },
  ],
}]);

// Same content, different position.
const diffPosition = diff([{
  a_start: 99, a_lines: 2, b_start: 99, b_lines: 2,
  lines: [
    { op: "equal", text: "let x = 1;" },
    { op: "delete", text: "let y = 2;" },
    { op: "insert", text: "let y = 3;" },
  ],
}]);

describe("diff fingerprint", () => {
  it("should distinguish diffs whose line content differs at the same position", async () => {
    const [h1, h2] = await Promise.all([
      makeDiffHash(diffContentA as any),
      makeDiffHash(diffContentB as any),
    ]);
    assert.notEqual(h1, h2, "defect 1: hash is blind to line content — same hunk shape hashes identically");
  });

  it("should distinguish diffs whose ops differ at the same position and shape", async () => {
    const [h1, h2] = await Promise.all([
      makeDiffHash(diffOpOrderA as any),
      makeDiffHash(diffOpOrderB as any),
    ]);
    assert.notEqual(h1, h2, "defect 1: hash is blind to ops — delete/insert order is invisible");
  });

  it("should distinguish diffs at different positions", async () => {
    const [h1, h2] = await Promise.all([
      makeDiffHash(diffContentA as any),
      makeDiffHash(diffPosition as any),
    ]);
    assert.notEqual(h1, h2, "hunk headers do discriminate — this is why defect 1 went unnoticed");
  });

  it("should be stable across repeated calls for the same input", async () => {
    const [h1, h2] = await Promise.all([
      makeDiffHash(diffContentA as any),
      makeDiffHash(diffContentA as any),
    ]);
    assert.equal(h1, h2);
  });
});
