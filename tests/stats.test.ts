// BDD scenarios: top-bar statistics (src/features/diff/stats.ts)
// Run: npm test   — or: node --test tests/stats.test.ts   (Node >= 22.18)
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeCoderStats, computeWriterStats, countLines, countWords } from "../src/features/diff/stats.ts";

type Line = { op: "equal" | "delete" | "insert"; text: string };
const one = (lines: Line[]) => ({
  hunks: [{
    a_start: 1, b_start: 1,
    a_lines: lines.filter((l) => l.op !== "insert").length,
    b_lines: lines.filter((l) => l.op !== "delete").length,
    lines,
  }],
});

describe("coder (line) stats", () => {
  it("should count added, removed and context lines", () => {
    const s = computeCoderStats(one([
      { op: "equal", text: "a" }, { op: "delete", text: "b" }, { op: "insert", text: "c" }, { op: "insert", text: "d" },
    ]) as any);
    assert.deepEqual([s.added, s.removed, s.unchanged, s.total], [2, 1, 1, 4]);
    assert.equal(s.similarityPct, 25);
  });

  it("should report 100% similarity for an empty (identical) result", () => {
    assert.equal(computeCoderStats({ hunks: [] }).similarityPct, 100);
  });

  it("should report zeros before any diff has run", () => {
    assert.deepEqual(computeCoderStats(null), { added: 0, removed: 0, unchanged: 0, total: 0, similarityPct: 0 });
  });
});

describe("writer (word) stats", () => {
  it("should count one changed word in a replaced line, not the whole line", () => {
    const s = computeWriterStats(one([
      { op: "delete", text: "the quick brown fox" },
      { op: "insert", text: "the quick brown cat" },
    ]) as any);
    assert.deepEqual([s.added, s.removed, s.unchanged], [1, 1, 3]);
  });

  it("should pair multi-line replacements row by row, as the side-by-side view does", () => {
    // Previously only an adjacent delete/insert pair was word-diffed: here d2/i1
    // were paired and d1, i2 counted as wholly removed/added.
    const s = computeWriterStats(one([
      { op: "delete", text: "alpha beta" },
      { op: "delete", text: "gamma delta" },
      { op: "insert", text: "alpha BETA" },
      { op: "insert", text: "gamma delta" },
    ]) as any);
    assert.deepEqual([s.added, s.removed, s.unchanged], [1, 1, 3]);
  });

  it("should count words, not whitespace tokens, as unchanged", () => {
    const s = computeWriterStats(one([
      { op: "delete", text: "one  two   three x" },
      { op: "insert", text: "one  two   three y" },
    ]) as any);
    assert.equal(s.unchanged, 3);
  });

  it("should count surplus inserted lines as added words", () => {
    const s = computeWriterStats(one([
      { op: "equal", text: "keep this" },
      { op: "insert", text: "brand new line" },
    ]) as any);
    assert.deepEqual([s.added, s.removed, s.unchanged], [3, 0, 2]);
  });
});

describe("word counting", () => {
  it("should count non-ASCII words and keep contractions whole", () => {
    assert.equal(countWords("naïve café don't 42"), 4);
    assert.equal(countWords("   "), 0);
  });
});

describe("stats over the whole compared text", () => {
  // Before has 9 lines; the change shows lines 2-9 with 4 replaced, so line 1
  // sits outside the change. It is still unchanged text.
  const before = ["intro", "", "keep", "Old one", "keep", "Old two", "keep", "", "Old three"].join("\n") + "\n";
  const hunk = one([
    { op: "equal", text: "" }, { op: "equal", text: "keep" },
    { op: "delete", text: "Old one" }, { op: "insert", text: "New one" },
    { op: "equal", text: "keep" },
    { op: "delete", text: "Old two" }, { op: "insert", text: "New two" },
    { op: "equal", text: "keep" }, { op: "equal", text: "" },
    { op: "delete", text: "Old three" }, { op: "insert", text: "New three" },
  ]);

  it("should count lines the way the engine splits them", () => {
    assert.equal(countLines(""), 0);
    assert.equal(countLines("a"), 1);
    assert.equal(countLines("a\n"), 1);
    assert.equal(countLines("a\n\n"), 2);
    assert.equal(countLines("a\r\nb\r\n"), 2);
  });

  it("should count unchanged lines outside the changes too", () => {
    assert.equal(computeCoderStats(hunk).unchanged, 5, "without the text: only lines shown in changes");
    const s = computeCoderStats(hunk, before);
    assert.deepEqual([s.added, s.removed, s.unchanged], [3, 3, 6]);
    assert.equal(s.similarityPct, 50);
  });

  it("should count unchanged words outside the changes too", () => {
    const s = computeWriterStats(hunk, before);
    // Before has 10 words; "Old" x3 are replaced by "New" x3.
    assert.deepEqual([s.added, s.removed, s.unchanged], [3, 3, 7]);
  });

  it("should not count case-only word differences when ignoring case", () => {
    const h = one([{ op: "delete", text: "Real change" }, { op: "insert", text: "real swap" }]);
    const s = computeWriterStats(h, "Real change\n", { ignoreCase: true });
    assert.deepEqual([s.added, s.removed, s.unchanged], [1, 1, 1]);
  });
});
