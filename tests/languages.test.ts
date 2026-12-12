// Syntax picker option list (src/features/syntax/languages.ts)
// Run: npm test   — or: node --test tests/languages.test.ts
//
// Product rule (mads, 2026-12-12): Plain Text is the default; language
// guessing is opt-in via the toolbar picker.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_LANGUAGE,
  SYNTAX_LANGUAGES,
  isKnownLanguage,
} from "../src/features/syntax/languages.ts";

describe("syntax languages", () => {
  it("defaults to plain text and lists it first", () => {
    assert.equal(DEFAULT_LANGUAGE, "plaintext");
    assert.equal(SYNTAX_LANGUAGES[0].id, "plaintext");
    assert.ok(isKnownLanguage(DEFAULT_LANGUAGE));
  });

  it("offers auto-detect as an opt-in, not the default", () => {
    assert.ok(isKnownLanguage("auto"));
    assert.notEqual(DEFAULT_LANGUAGE, "auto");
  });

  it("has unique ids and non-empty labels", () => {
    const ids = SYNTAX_LANGUAGES.map((l) => l.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(SYNTAX_LANGUAGES.every((l) => l.label.length > 0));
  });

  it("rejects unknown ids so saved prefs cannot inject garbage", () => {
    assert.equal(isKnownLanguage("klingon"), false);
    assert.equal(isKnownLanguage(""), false);
  });
});
