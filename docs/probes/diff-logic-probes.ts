// Probes against JiffyDiffy's real TS modules.
// Run from the repo root: node --experimental-strip-types docs/probes/diff-logic-probes.ts
// NOTE: 2 FAILs are expected on current code — they are the documented defects
// (content-blind hash, invertMap off-by-one) from docs/diff-logic-review-20261211.md.
// They should flip to PASS once those defects are fixed; treat as regression seeds.
import { wordDiff } from "../../src/utils/word-diff.ts";
import { buildLineMapAtoB, invertMap } from "../../src/features/diff/line-map.ts";
import { alignHunk } from "../../src/features/diff/align-side-by-side.ts";
import { makeDiffHash } from "../../src/utils/diff-hash.ts";

let pass = 0, fail = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}  ${detail}`); }
}

// ---------- 1. diff-hash: content-independence ----------
// Engine wire format (Rust serde): lines are {op, text}
const hunkBase = { a_start: 1, a_lines: 2, b_start: 1, b_lines: 2 };
const diff1 = { hunks: [{ ...hunkBase, lines: [
  { op: "equal", text: "let x = 1;" },
  { op: "delete", text: "let y = 2;" },
  { op: "insert", text: "let y = 3;" },
] }] };
const diff2 = { hunks: [{ ...hunkBase, lines: [
  { op: "equal", text: "let x = 1;" },
  { op: "delete", text: "TOTALLY DIFFERENT CODE;" },
  { op: "insert", text: "and MORE DIFFERENT CODE;" },
] }] };
const diff3 = { hunks: [{ a_start: 99, a_lines: 2, b_start: 99, b_lines: 2, lines: [
  { op: "equal", text: "let x = 1;" },
  { op: "delete", text: "let y = 2;" },
  { op: "insert", text: "let y = 3;" },
] }] };
const h1 = await makeDiffHash(diff1 as any);
const h2 = await makeDiffHash(diff2 as any);
const h3 = await makeDiffHash(diff3 as any);
check("hash: different line CONTENT must differ", h1 !== h2, `h1==h2 (${h1.slice(0,16)}...)`);
check("hash: different hunk header must differ", h1 !== h3);
check("hash: deterministic for same input", h1 === (await makeDiffHash(diff1 as any)));

// ---------- 2. invertMap: replaced-line mapping ----------
// A = [x, y, w]  B = [x, z, w]   (y replaced by z, mid-file)
// Engine (similar) emits delete-before-insert within a replace:
const midReplace = { hunks: [{
  a_start: 1, a_lines: 3, b_start: 1, b_lines: 3,
  lines: [
    { op: "equal", text: "x" },
    { op: "delete", text: "y" },
    { op: "insert", text: "z" },
    { op: "equal", text: "w" },
  ],
}] };
const fwd = buildLineMapAtoB(midReplace as any, 3, 3);
const inv = invertMap(midReplace as any, 3, 3);
check("fwd map: A line1 (y) -> B line1 (z's slot)", fwd(1) === 1, `got ${fwd(1)}`);
check("inv map: B line1 (z) -> A line1 (y's slot)", inv(1) === 1, `got ${inv(1)} (expect 1)`);
check("inv map: B line2 (w) -> A line2 (w)", inv(2) === 2, `got ${inv(2)}`);

// Contrast: replace at END of file (clamp masks the ordering issue)
// A = [x, y]  B = [x, z]
const endReplace = { hunks: [{
  a_start: 1, a_lines: 2, b_start: 1, b_lines: 2,
  lines: [
    { op: "equal", text: "x" },
    { op: "delete", text: "y" },
    { op: "insert", text: "z" },
  ],
}] };
const invEnd = invertMap(endReplace as any, 2, 2);
check("inv map (end-of-file): B line1 (z) -> A line1 (y)", invEnd(1) === 1, `got ${invEnd(1)}`);

// ---------- 3. wordDiff invariants ----------
const pairs: Array<[string, string]> = [
  ["hello world", "hello there"],
  ["", "abc"],
  ["abc", ""],
  ["a  b", "a b"],
  ["x", "x"],
  ["the quick brown fox", "the quick brown cat"],
  ["a\nb", "a b"],
  ["  leading", "leading  "],
];
let preserveOk = true, lcsOk = true;
for (const [a, b] of pairs) {
  const { aTokens, bTokens } = wordDiff(a, b);
  if (aTokens.map(t => t.t).join("") !== a) { preserveOk = false; console.log(`  preserve-A fail: ${JSON.stringify(a)}`); }
  if (bTokens.map(t => t.t).join("") !== b) { preserveOk = false; console.log(`  preserve-B fail: ${JSON.stringify(b)}`); }
  const sharedA = aTokens.filter(t => !t.del).length;
  const sharedB = bTokens.filter(t => !t.ins).length;
  if (sharedA !== sharedB) { lcsOk = false; console.log(`  LCS-count mismatch for ${JSON.stringify(a)} vs ${JSON.stringify(b)}: ${sharedA} vs ${sharedB}`); }
}
check("wordDiff: token conservation (A and B reconstruct exactly)", preserveOk);
check("wordDiff: shared-token counts match both sides (LCS consistent)", lcsOk);

// empty-string token artifact from split(/(\s+)/)
const ew = wordDiff(" a", " a");
const hasEmpty = ew.aTokens.some(t => t.t === "");
check("wordDiff: leading-space input yields empty-string tokens (artifact)", hasEmpty, `tokens: ${JSON.stringify(ew.aTokens)}`);

// ---------- 4. alignHunk conservation ----------
const h = {
  a_start: 10, b_start: 20, a_lines: 4, b_lines: 4,
  lines: [
    { op: "delete", text: "d1" },
    { op: "insert", text: "i1" },
    { op: "equal", text: "e1" },
    { op: "delete", text: "d2" },
    { op: "delete", text: "d3" },
    { op: "insert", text: "i2" },
  ],
} as any;
const al = alignHunk(h);
const leftTexts = al.rows.map(r => r.left?.text).filter(Boolean);
const rightTexts = al.rows.map(r => r.right?.text).filter(Boolean);
check("align: all lines conserved", leftTexts.join(",") === "d1,e1,d2,d3" && rightTexts.join(",") === "i1,e1,i2",
  `L=[${leftTexts}] R=[${rightTexts}]`);
check("align: a-numbering starts at a_start", al.rows[0].left?.ln === 10 || al.rows[0].left === undefined ? true : al.rows.find(r=>r.left)?.left.ln === 10, `first left ln=${al.rows.find(r=>r.left)?.left?.ln}`);
const eqRow = al.rows.find(r => r.left?.op === "equal");
check("align: equal row pairs both sides with independent numbering", !!eqRow && eqRow.left!.ln !== eqRow.right!.ln || (eqRow!.left!.ln === 11 && eqRow!.right!.ln === 21), `eq row: ${JSON.stringify(eqRow)}`);

// ---------- 5. null-diff map ----------
const ident = buildLineMapAtoB(null, 5, 3);
check("null diff: identity map with clamp", ident(0) === 0 && ident(4) === 2 && ident(99) === 2, `got ${ident(0)},${ident(4)},${ident(99)}`);

console.log(`\n${pass} passed, ${fail} failed`);
