// BDD scenarios: side-by-side row alignment (src/features/diff/align-side-by-side.ts)
// Run: npm test   — or: node --test tests/align.test.ts   (Node >= 22.18)
//
// This module is the single pairing implementation shared by DiffView
// (rendering) and the Writer stats; DiffView's inline copy was removed.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { alignHunk } from "../src/features/diff/align-side-by-side.ts";

type Line = { op: "equal" | "delete" | "insert"; text: string };
type Hunk = {
  a_start: number; a_lines: number; b_start: number; b_lines: number; lines: Line[];
};

describe("side-by-side alignment", () => {
  it("should conserve every line on both sides", () => {
    const h: Hunk = {
      a_start: 10, b_start: 20, a_lines: 4, b_lines: 4,
      lines: [
        { op: "delete", text: "d1" },
        { op: "insert", text: "i1" },
        { op: "equal", text: "e1" },
        { op: "delete", text: "d2" },
        { op: "delete", text: "d3" },
        { op: "insert", text: "i2" },
      ],
    };
    const { rows } = alignHunk(h);
    const left = rows.map((r: any) => r.left?.text).filter(Boolean).join(",");
    const right = rows.map((r: any) => r.right?.text).filter(Boolean).join(",");
    assert.equal(left, "d1,e1,d2,d3");
    assert.equal(right, "i1,e1,i2");
  });

  it("should number each side independently from its own hunk start", () => {
    const h: Hunk = {
      a_start: 10, b_start: 20, a_lines: 4, b_lines: 4,
      lines: [
        { op: "delete", text: "d1" },
        { op: "insert", text: "i1" },
        { op: "equal", text: "e1" },
        { op: "delete", text: "d2" },
        { op: "delete", text: "d3" },
        { op: "insert", text: "i2" },
      ],
    };
    const { rows } = alignHunk(h);
    const leftRows: any[] = rows.filter((r: any) => r.left);
    const rightRows: any[] = rows.filter((r: any) => r.right);
    assert.equal(leftRows[0].left.ln, 10, "A side starts at a_start");
    assert.equal(rightRows[0].right.ln, 20, "B side starts at b_start");
    const eq: any = leftRows.find((r: any) => r.left.op === "equal");
    assert.equal(eq.left.ln, 11, "A numbering increments per A-side line");
    assert.equal(eq.right.ln, 21, "B numbering increments per B-side line");
  });

  it("should handle insert-first ordering within a replace", () => {
    const h: Hunk = {
      a_start: 1, a_lines: 2, b_start: 1, b_lines: 2,
      lines: [
        { op: "insert", text: "i1" },
        { op: "delete", text: "d1" },
        { op: "equal", text: "e1" },
      ],
    };
    const { rows } = alignHunk(h);
    const left = rows.map((r: any) => r.left?.text).filter(Boolean).join(",");
    const right = rows.map((r: any) => r.right?.text).filter(Boolean).join(",");
    assert.equal(left, "d1,e1");
    assert.equal(right, "i1,e1");
  });

  it("should handle multiple replace blocks in one hunk", () => {
    const h: Hunk = {
      a_start: 5, a_lines: 4, b_start: 7, b_lines: 4,
      lines: [
        { op: "equal", text: "keep1" },
        { op: "delete", text: "old1" },
        { op: "insert", text: "new1" },
        { op: "equal", text: "keep2" },
        { op: "delete", text: "old2" },
        { op: "delete", text: "old3" },
        { op: "insert", text: "new2" },
      ],
    };
    const { rows } = alignHunk(h);
    const left = rows.map((r: any) => r.left?.text).filter(Boolean).join(",");
    const right = rows.map((r: any) => r.right?.text).filter(Boolean).join(",");
    assert.equal(left, "keep1,old1,keep2,old2,old3");
    assert.equal(right, "keep1,new1,keep2,new2");
  });

  it("should pair equal lines across both sides with independent numbering", () => {
    const h: Hunk = {
      a_start: 1, a_lines: 1, b_start: 100, b_lines: 1,
      lines: [{ op: "equal", text: "same" }],
    };
    const { rows } = alignHunk(h);
    assert.equal(rows.length, 1);
    const row: any = rows[0];
    assert.equal(row.left.ln, 1);
    assert.equal(row.right.ln, 100);
  });
});

describe("unchanged lines matched by an ignore option", () => {
  it("should show each side's own text when the engine sends b_text", () => {
    const { rows } = alignHunk({
      a_start: 1, a_lines: 2, b_start: 1, b_lines: 2,
      lines: [
        { op: "equal", text: "Run Compare", b_text: "run compare" },
        { op: "equal", text: "same" },
      ] as any,
    });
    assert.equal(rows[0].left!.text, "Run Compare");
    assert.equal(rows[0].right!.text, "run compare");
    assert.equal(rows[1].right!.text, "same", "no b_text: both sides are identical");
  });
});
