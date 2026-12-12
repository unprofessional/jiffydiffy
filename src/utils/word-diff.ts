// tiny word-diff: LCS over tokens (words + whitespace)

export type ATok = { t: string; del?: boolean };
export type BTok = { t: string; ins?: boolean };
export type WordDiff = {
  aTokens: ATok[];
  bTokens: BTok[];
  /** false when the input exceeded the budget and the middle was marked wholesale. */
  exact: boolean;
};

/**
 * Upper bound on DP cells for one line pair. The DP runs on the UI thread, so
 * an unbounded matrix lets a single minified line (~30k tokens a side, ~10^9
 * cells) freeze or OOM the renderer.
 */
export const MAX_DP_CELLS = 2_000_000;

export function tokenize(s: string): string[] {
  // split with a capture group keeps the whitespace runs; drop the empty
  // strings it yields at leading/trailing whitespace.
  return s.split(/(\s+)/).filter((t) => t.length > 0);
}

export function wordDiff(aText: string, bText: string, maxCells = MAX_DP_CELLS): WordDiff {
  const A = tokenize(aText), B = tokenize(bText);
  const aTokens: ATok[] = [];
  const bTokens: BTok[] = [];

  // Common prefix/suffix are always part of some LCS, so trimming them is
  // exact and shrinks the DP for the typical "one word changed" line.
  let pre = 0;
  while (pre < A.length && pre < B.length && A[pre] === B[pre]) pre++;
  let suf = 0;
  while (
    suf < A.length - pre && suf < B.length - pre &&
    A[A.length - 1 - suf] === B[B.length - 1 - suf]
  ) suf++;

  for (let k = 0; k < pre; k++) { aTokens.push({ t: A[k] }); bTokens.push({ t: B[k] }); }

  const a = A.slice(pre, A.length - suf);
  const b = B.slice(pre, B.length - suf);
  const m = a.length, n = b.length;
  const exact = (m + 1) * (n + 1) <= maxCells;

  if (!exact) {
    for (const t of a) aTokens.push({ t, del: true });
    for (const t of b) bTokens.push({ t, ins: true });
  } else if (m > 0 || n > 0) {
    const w = n + 1;
    const dp = new Uint32Array((m + 1) * w);
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i * w + j] = a[i] === b[j]
          ? dp[(i + 1) * w + j + 1] + 1
          : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }
    let i = 0, j = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) {
        aTokens.push({ t: a[i] });
        bTokens.push({ t: b[j] });
        i++; j++;
      } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) {
        aTokens.push({ t: a[i], del: true });
        i++;
      } else {
        bTokens.push({ t: b[j], ins: true });
        j++;
      }
    }
    while (i < m) aTokens.push({ t: a[i++], del: true });
    while (j < n) bTokens.push({ t: b[j++], ins: true });
  }

  for (let k = A.length - suf; k < A.length; k++) aTokens.push({ t: A[k] });
  for (let k = B.length - suf; k < B.length; k++) bTokens.push({ t: B[k] });

  return { aTokens, bTokens, exact };
}
