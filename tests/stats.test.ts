// BDD scenarios: top-bar statistics (src/features/diff/stats.ts)
// Run: npm test   — or: node --test tests/stats.test.ts   (Node >= 22.18)
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeCoderStats, computeWriterStats, countWords } from "../src/features/diff/stats.ts";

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
