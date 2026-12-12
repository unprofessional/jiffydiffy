// Pure highlight pipeline (src/features/syntax/highlight-lines.ts)
// Run: npm test   — or: node --test tests/highlight-lines.test.ts
//
// Regression guard for the PR #12 review: Plain Text (the default) must
// never call hljs. "plaintext" is unregistered in our core build, so the
// old path threw + console.error'd on every edit in every pane.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  highlightLines,
  type HljsLike,
} from "../src/features/syntax/highlight-lines.ts";

const spyHljs = (calls: string[]): HljsLike => ({
  highlightAuto: (v) => {
    calls.push("auto");
    return { value: `<span>${v}</span>`, language: "javascript" };
  },
  highlight: (v, o) => {
    calls.push(o.language);
    return { value: `<b>${v}</b>`, language: o.language };
  },
});

describe("highlightLines", () => {
  it("plaintext never calls hljs and escapes the text", () => {
    const calls: string[] = [];
    const out = highlightLines("a < b & c\nd", "plaintext", spyHljs(calls));
    assert.deepEqual(calls, []);
    assert.equal(out.language, "plaintext");
    assert.deepEqual(out.linesHtml, ["a &lt; b &amp; c", "d"]);
  });

  it("plaintext keeps empty lines as &nbsp; so heights match", () => {
    const out = highlightLines("a\n\nb", "plaintext", spyHljs([]));
    assert.deepEqual(out.linesHtml, ["a", "&nbsp;", "b"]);
  });

  it("empty value short-circuits without hljs", () => {
    const calls: string[] = [];
    const out = highlightLines("", "auto", spyHljs(calls));
    assert.deepEqual(calls, []);
    assert.deepEqual(out.linesHtml, [""]);
  });

  it("auto uses highlightAuto and reports the detected language", () => {
    const calls: string[] = [];
    const out = highlightLines("const x = 1", "auto", spyHljs(calls));
    assert.deepEqual(calls, ["auto"]);
    assert.equal(out.language, "javascript");
  });

  it("explicit language goes through highlight", () => {
    const calls: string[] = [];
    const out = highlightLines("x", "typescript", spyHljs(calls));
    assert.deepEqual(calls, ["typescript"]);
    assert.equal(out.language, "typescript");
  });

  it("falls back to escaped text when hljs throws", () => {
    const boom: HljsLike = {
      highlightAuto: () => {
        throw new Error("nope");
      },
      highlight: () => {
        throw new Error("Unknown language");
      },
    };
    const out = highlightLines("a < b", "klingon", boom);
    assert.deepEqual(out.linesHtml, ["a &lt; b"]);
    assert.equal(out.language, "klingon");
  });
});
