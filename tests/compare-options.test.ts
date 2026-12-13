// BDD scenarios: the Options menu (src/features/diff/compare-options.ts)
// and its run-lock / history wiring.
// Run: pnpm test   — or: node --test tests/compare-options.test.ts   (Node >= 22.18)
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_COMPARE_OPTIONS, isCustomized, normalizeOptions, toDiffOptions,
} from "../src/features/diff/compare-options.ts";
import { sameRun } from "../src/hooks/use-diff-run-lock.ts";
import { buildEntry, parseStored } from "../src/state/recent-diffs-store.ts";

const result = { hunks: [] };

describe("compare options", () => {
  it("should map every option onto the engine's DiffOptions", () => {
    assert.deepEqual(
      toDiffOptions({ ignoreCase: true, ignoreWhitespace: true, contextLines: 0 }),
      { ignore_case: true, ignore_whitespace: true, context_lines: 0 },
    );
  });

  it("should default to the context the app always used (2 lines)", () => {
    assert.deepEqual(toDiffOptions(DEFAULT_COMPARE_OPTIONS),
      { ignore_case: false, ignore_whitespace: false, context_lines: 2 });
  });

  it("should keep context lines within the menu's 0–5 range", () => {
    assert.equal(toDiffOptions({ ...DEFAULT_COMPARE_OPTIONS, contextLines: 99 }).context_lines, 5);
    assert.equal(toDiffOptions({ ...DEFAULT_COMPARE_OPTIONS, contextLines: -3 }).context_lines, 0);
  });

  it("should flag options that differ from the defaults", () => {
    assert.equal(isCustomized(DEFAULT_COMPARE_OPTIONS), false);
    assert.equal(isCustomized({ ...DEFAULT_COMPARE_OPTIONS, ignoreCase: true }), true);
  });
});

describe("options in the run lock", () => {
  it("should re-enable Compare when only an option changes", () => {
    const last = { left: "a", right: "b", options: DEFAULT_COMPARE_OPTIONS };
    assert.equal(sameRun(last, { left: "a", right: "b", options: { ...DEFAULT_COMPARE_OPTIONS } }), true);
    assert.equal(sameRun(last, { left: "a", right: "b", options: { ...DEFAULT_COMPARE_OPTIONS, ignoreWhitespace: true } }), false);
    assert.equal(sameRun(last, { left: "a", right: "b", options: { ...DEFAULT_COMPARE_OPTIONS, contextLines: 3 } }), false);
  });
});

describe("options in history", () => {
  it("should save the options a result was produced with", () => {
    const options = { ignoreCase: true, ignoreWhitespace: false, contextLines: 1 };
    const e = buildEntry({ result, aText: "a", bText: "b", options }, "h", "1", 0);
    const [back] = parseStored(JSON.stringify([e]));
    assert.deepEqual(normalizeOptions(back.options), options);
  });

  it("should restore entries saved before options existed as the defaults", () => {
    const e = buildEntry({ result, aText: "a", bText: "b" }, "h", "1", 0);
    assert.equal("options" in e, false);
    const [back] = parseStored(JSON.stringify([e]));
    assert.deepEqual(normalizeOptions(back.options), DEFAULT_COMPARE_OPTIONS);
  });

  it("should fall back field by field on malformed stored options", () => {
    assert.deepEqual(
      normalizeOptions({ ignoreCase: "yes", ignoreWhitespace: true, contextLines: NaN }),
      { ignoreCase: false, ignoreWhitespace: true, contextLines: 2 },
    );
    assert.deepEqual(normalizeOptions(null), DEFAULT_COMPARE_OPTIONS);
  });
});
