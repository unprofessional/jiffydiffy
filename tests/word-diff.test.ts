// BDD scenarios: word-level diff (src/utils/word-diff.ts)
// Run: npm test   — or: node --test tests/word-diff.test.ts   (Node >= 22.18)
//
// Regression guards for defect 6 (empty tokens from split(/(\s+)/)) and
// defect 7 (unbounded O(m*n) DP on the UI thread) from
// docs/diff-logic-review-20261211.md.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { wordDiff } from "../src/utils/word-diff.ts";

const pairs: Array<[string, string]> = [
  ["hello world", "hello there"],
  ["", "abc"],
  ["abc", ""],
  ["a  b", "a b"],
  ["x", "x"],
  ["the quick brown fox", "the quick brown cat"],
  ["a\nb", "a b"],
  ["one two three", "three two one"],
];

// Independent reference: classic LCS length DP over token sequences.
// Tokenisation matches wordDiff's alphabet but filters empties; all oracle
// cases below avoid leading/trailing whitespace so no empties can arise.
const tokenize = (s: string) => s.split(/(\s+)/).filter((t) => t.length > 0);
function lcsLength(a: string[], b: string[]): number {
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  return dp[0][0];
}

describe("word-level diff", () => {
  it("should reconstruct both sides exactly from the emitted tokens", () => {
    for (const [a, b] of pairs) {
      const { aTokens, bTokens } = wordDiff(a, b);
      assert.equal(aTokens.map((t) => t.t).join(""), a, `A side must reconstruct for ${JSON.stringify(a)}`);
      assert.equal(bTokens.map((t) => t.t).join(""), b, `B side must reconstruct for ${JSON.stringify(b)}`);
    }
  });

  it("should mark the same number of shared tokens on both sides", () => {
    for (const [a, b] of pairs) {
      const { aTokens, bTokens } = wordDiff(a, b);
      const sharedA = aTokens.filter((t) => !t.del).length;
      const sharedB = bTokens.filter((t) => !t.ins).length;
      assert.equal(sharedA, sharedB, `LCS consistency for ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    }
  });

  it("should agree with a brute-force LCS oracle on small inputs", () => {
    const oracleCases: Array<[string, string]> = [
      ["a b c d", "a x c d"],
      ["the cat sat", "the dog sat"],
      ["one two three four", "four three two one"],
      ["alpha beta", "beta gamma"],
      ["q", "q"],
      ["keep this same", "keep this same"],
    ];
    for (const [a, b] of oracleCases) {
      const { aTokens } = wordDiff(a, b);
      const shared = aTokens.filter((t) => !t.del).length;
      const expected = lcsLength(tokenize(a), tokenize(b));
      assert.equal(shared, expected, `shared-token count must equal LCS length for ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    }
  });

  it("should be deterministic across calls", () => {
    for (const [a, b] of pairs) {
      const r1 = wordDiff(a, b);
      const r2 = wordDiff(a, b);
      assert.deepEqual(r1, r2, `determinism for ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    }
  });

  it("should not emit empty-string tokens for leading or trailing whitespace", () => {
    const { aTokens, bTokens } = wordDiff("  leading", "trailing  ");
    const emptyA = aTokens.filter((t) => t.t === "").length;
    const emptyB = bTokens.filter((t) => t.t === "").length;
    assert.equal(emptyA, 0, `defect 6: split(/(\\s+)/) yields empty tokens on A (got ${emptyA})`);
    assert.equal(emptyB, 0, `defect 6: split(/(\\s+)/) yields empty tokens on B (got ${emptyB})`);
  });

  it("should bound work on very long lines (minified input)", () => {
    // ~30k tokens a side: the unbounded DP was ~10^9 cells and hung the UI.
    const a = Array.from({ length: 15_000 }, (_, i) => `a${i}`).join(" ");
    const b = Array.from({ length: 15_000 }, (_, i) => `b${i}`).join(" ");
    const started = performance.now();
    const { aTokens, bTokens, exact } = wordDiff(a, b);
    assert.ok(performance.now() - started < 1000, "must return promptly");
    assert.equal(exact, false, "result is flagged as approximate");
    assert.equal(aTokens.map((t) => t.t).join(""), a, "A still reconstructs");
    assert.equal(bTokens.map((t) => t.t).join(""), b, "B still reconstructs");
  });

  it("should stay exact on long lines that differ in only one word", () => {
    // Common prefix/suffix trimming keeps the typical edit within budget.
    const words = Array.from({ length: 20_000 }, (_, i) => `w${i}`);
    const a = words.join(" ");
    const b = [...words.slice(0, 10_000), "CHANGED", ...words.slice(10_001)].join(" ");
    const { aTokens, bTokens, exact } = wordDiff(a, b);
    assert.equal(exact, true);
    assert.deepEqual(aTokens.filter((t) => t.del).map((t) => t.t), ["w10000"]);
    assert.deepEqual(bTokens.filter((t) => t.ins).map((t) => t.t), ["CHANGED"]);
  });

  it("should fall back to marking the changed middle wholesale over budget", () => {
    const { aTokens, bTokens, exact } = wordDiff("keep x y keep", "keep y x keep", {}, 4);
    assert.equal(exact, false);
    assert.deepEqual(aTokens.map((t) => [t.t, !!t.del]), [
      ["keep", false], [" ", false], ["x", true], [" ", true], ["y", true], [" ", false], ["keep", false],
    ]);
    assert.equal(bTokens.filter((t) => t.ins).map((t) => t.t).join(""), "y x");
  });
});

describe("word highlights follow the Compare options", () => {
  const marked = (r: ReturnType<typeof wordDiff>) => ({
    del: r.aTokens.filter((t) => t.del).map((t) => t.t),
    ins: r.bTokens.filter((t) => t.ins).map((t) => t.t),
  });

  it("should not mark case-only differences when ignoring case", () => {
    const a = "**Real comparisons** should change";
    const b = "**real comparisons** may change";
    assert.deepEqual(marked(wordDiff(a, b)), { del: ["**Real", "should"], ins: ["**real", "may"] });
    const r = wordDiff(a, b, { ignoreCase: true });
    assert.deepEqual(marked(r), { del: ["should"], ins: ["may"] });
    assert.equal(r.bTokens.map((t) => t.t).join(""), b, "tokens keep their own casing");
  });

  it("should not mark spacing differences when ignoring spaces and tabs", () => {
    const r = wordDiff("  keep\tthis  old", "keep this new  ", { ignoreWhitespace: true });
    assert.deepEqual(marked(r), { del: ["old"], ins: ["new"] });
  });

  it("should still mark spacing by default", () => {
    const r = wordDiff("a  b", "a b");
    assert.deepEqual(marked(r), { del: ["  "], ins: [" "] });
  });
});
