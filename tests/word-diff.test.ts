// BDD scenarios: word-level diff (src/utils/word-diff.ts)
// Run: npm test   — or: node --test tests/word-diff.test.ts   (Node >= 22.18)
//
// EXPECTED on current source: 5 pass, 1 fail, 1 todo.
// The failure documents defect 6 from docs/diff-logic-review-20261211.md
// (split(/(\s+)/) emits empty-string tokens at leading/trailing whitespace).
// The todo documents defect 7 (no size budget on the O(m*n) DP — a minified
// single line can hang the renderer); it is deliberately NOT executed because
// running it would reproduce the hang.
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

  it.todo("should bound work on very long lines (minified input)");
  // defect 7: the O(m*n) DP matrix is built per replaced line pair with no
  // guard and on the UI thread. ~30k-token minified line -> ~10^9 cells.
  // Executing this scenario would reproduce the hang, so it stays a todo
  // until a size budget exists. The Rust side has a 1.5s timeout; this does not.
});
