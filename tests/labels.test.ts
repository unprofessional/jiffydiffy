// BDD scenarios: plain-language labels (src/features/diff/labels.ts)
// Run: pnpm test   — or: node --test tests/labels.test.ts   (Node >= 22.18)
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  changeCountLabel, changeRangeLabel, historyTitle, historyWhen,
} from "../src/features/diff/labels.ts";

describe("change count", () => {
  it("should read naturally for zero, one and many", () => {
    assert.equal(changeCountLabel(0), "No differences");
    assert.equal(changeCountLabel(1), "1 change");
    assert.equal(changeCountLabel(7), "7 changes");
  });
});

describe("change range", () => {
  it("should show both sides' line ranges for a mixed change", () => {
    assert.equal(changeRangeLabel({ a_start: 1, a_lines: 4, b_start: 1, b_lines: 4 }), "Lines 1–4 → 1–4");
    assert.equal(changeRangeLabel({ a_start: 8, a_lines: 3, b_start: 8, b_lines: 4 }), "Lines 8–10 → 8–11");
  });

  it("should use the singular for a one-line change on both sides", () => {
    assert.equal(changeRangeLabel({ a_start: 3, a_lines: 1, b_start: 3, b_lines: 1 }), "Line 3 → 3");
  });

  it("should say 'added' when the Before side is empty (context 0)", () => {
    assert.equal(changeRangeLabel({ a_start: 3, a_lines: 0, b_start: 4, b_lines: 2 }), "Lines 4–5 added");
    assert.equal(changeRangeLabel({ a_start: 3, a_lines: 0, b_start: 4, b_lines: 1 }), "Line 4 added");
  });

  it("should say 'removed' when the After side is empty (context 0)", () => {
    assert.equal(changeRangeLabel({ a_start: 7, a_lines: 1, b_start: 6, b_lines: 0 }), "Line 7 removed");
  });

  it("should never use jargon", () => {
    const s = changeRangeLabel({ a_start: 1, a_lines: 4, b_start: 1, b_lines: 5 });
    assert.doesNotMatch(s, /hunk|A:|B:/i);
  });
});

describe("history labels", () => {
  const now = new Date(2026, 11, 13, 15, 0).getTime();

  it("should say Today / Yesterday for recent entries", () => {
    assert.match(historyWhen(new Date(2026, 11, 13, 13, 46).getTime(), now, "en-US"), /^Today, 1:46\sPM$/);
    assert.match(historyWhen(new Date(2026, 11, 12, 15, 34).getTime(), now, "en-US"), /^Yesterday, 3:34\sPM$/);
  });

  it("should show a short date for older entries, adding the year only if it differs", () => {
    assert.equal(historyWhen(new Date(2026, 11, 9).getTime(), now, "en-US"), "Dec 9");
    assert.equal(historyWhen(new Date(2025, 11, 9).getTime(), now, "en-US"), "Dec 9, 2025");
  });

  it("should title an entry by its first line of text", () => {
    assert.equal(historyTitle({ aPreview: "The quick brown fox", bPreview: "x" }), "The quick brown fox");
    assert.equal(historyTitle({ aPreview: "  ", bPreview: "only after" }), "only after");
    assert.equal(historyTitle({}), "Untitled comparison");
  });
});
