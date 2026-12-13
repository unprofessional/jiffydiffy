// BDD scenarios: diff fingerprint (src/utils/diff-hash.ts)
// Run: npm test   — or: node --test tests/diff-hash.test.ts   (Node >= 22.18;
// on 22.6–22.17 add --experimental-strip-types)
//
// Regression guard for defect 1 (docs/diff-logic-review-20261211.md): the v1
// serializer hashed ln.t / ln.s, fields that do not exist on the Rust wire
// format ({op, text}), so line content and ops were invisible to the hash.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { makeDiffHash, stableSerialize, DIFF_HASH_VERSION } from "../src/utils/diff-hash.ts";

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

  it("should distinguish diffs computed with different options", async () => {
    const [h1, h2] = await Promise.all([
      makeDiffHash(diffContentA as any, { ignore_case: false }),
      makeDiffHash(diffContentA as any, { ignore_case: true }),
    ]);
    assert.notEqual(h1, h2);
  });

  it("should ignore option key order", async () => {
    const [h1, h2] = await Promise.all([
      makeDiffHash(diffContentA as any, { a: 1, b: 2 }),
      makeDiffHash(diffContentA as any, { b: 2, a: 1 }),
    ]);
    assert.equal(h1, h2);
  });

  it("should carry a scheme version so old fingerprints can never collide", () => {
    assert.equal(JSON.parse(stableSerialize(diffContentA as any)).v, DIFF_HASH_VERSION);
  });

  it("should treat a null diff and an empty diff alike", () => {
    assert.equal(stableSerialize(null), stableSerialize({ hunks: [] }));
  });
});

describe("b_text in the fingerprint", () => {
  const base = { a_start: 1, a_lines: 1, b_start: 1, b_lines: 1 };
  it("should leave hashes of results without b_text unchanged", () => {
    const plain = stableSerialize({ hunks: [{ ...base, lines: [{ op: "equal", text: "x" }] }] } as any);
    assert.ok(plain.includes('["equal","x"]'));
  });
  it("should tell apart results whose After text differs only in b_text", () => {
    const one = stableSerialize({ hunks: [{ ...base, lines: [{ op: "equal", text: "X", b_text: "x" }] }] } as any);
    const two = stableSerialize({ hunks: [{ ...base, lines: [{ op: "equal", text: "X", b_text: "X " }] }] } as any);
    assert.notEqual(one, two);
  });
});
