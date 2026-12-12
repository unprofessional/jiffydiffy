// BDD scenarios: when "Run Diff" is available (src/features/diff/run-gate.ts,
// src/hooks/use-diff-run-lock.ts)
// Run: npm test   — or: node --test tests/run-gate.test.ts   (Node >= 22.18)
//
// Covers defect 9: the disabled button always said "No changes since last
// run", even for empty or identical panes.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runBlockReason, RUN_BLOCK_MESSAGE } from "../src/features/diff/run-gate.ts";
import { sameRun } from "../src/hooks/use-diff-run-lock.ts";

describe("run gate", () => {
  it("should explain that both panes need text", () => {
    assert.equal(runBlockReason("", "b", false), "empty");
    assert.equal(runBlockReason("a", "   \n", false), "empty");
  });

  it("should explain that identical panes have nothing to diff", () => {
    assert.equal(runBlockReason("same", "same", false), "identical");
  });

  it("should only blame the last run when the input is otherwise runnable", () => {
    assert.equal(runBlockReason("a", "b", true), "unchanged");
    assert.equal(runBlockReason("a", "b", false), null);
  });

  it("should have a distinct message for every reason", () => {
    const msgs = Object.values(RUN_BLOCK_MESSAGE);
    assert.equal(new Set(msgs).size, msgs.length);
  });
});

describe("run lock", () => {
  it("should not lock before any run", () => {
    assert.equal(sameRun(null, { left: "a", right: "b" }), false);
  });

  it("should lock while the panes match the last run and unlock on any edit", () => {
    const last = { left: "a", right: "b" };
    assert.equal(sameRun(last, { left: "a", right: "b" }), true);
    assert.equal(sameRun(last, { left: "a!", right: "b" }), false);
    assert.equal(sameRun(last, { left: "a", right: "b!" }), false);
  });

  it("should unlock when diff-affecting options change", () => {
    const last = { left: "a", right: "b", options: { ignore_case: false } };
    assert.equal(sameRun(last, { left: "a", right: "b", options: { ignore_case: true } }), false);
  });

  it("should ignore option key order", () => {
    const last = { left: "a", right: "b", options: { ignore_case: true, context_lines: 2 } };
    assert.equal(sameRun(last, { left: "a", right: "b", options: { context_lines: 2, ignore_case: true } }), true);
  });
});
