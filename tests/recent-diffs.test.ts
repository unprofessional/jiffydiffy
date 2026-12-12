// BDD scenarios: recent-diffs history (src/state/recent-diffs-store.ts)
// Run: npm test   — or: node --test tests/recent-diffs.test.ts   (Node >= 22.18)
//
// Covers defect 1 × recents (content-blind hash dropped real diffs) and the
// store half of defect 2 (each entry must pair a result with its own text).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { makeDiffHash } from "../src/utils/diff-hash.ts";
import {
  buildEntry, derivePreview, insertRecent, parseStored, MAX_RECENTS,
} from "../src/state/recent-diffs-store.ts";

type Line = { op: "equal" | "delete" | "insert"; text: string };
const replace = (from: string, to: string) => ({
  hunks: [{ a_start: 1, a_lines: 1, b_start: 1, b_lines: 1, lines: [
    { op: "delete", text: from }, { op: "insert", text: to },
  ] as Line[] }],
});

async function entry(result: any, aText: string, bText: string, id: string, now = 0) {
  return buildEntry({ result, aText, bText }, await makeDiffHash(result), id, now);
}

describe("recent diffs", () => {
  it("should keep two different diffs that share a hunk shape", async () => {
    let items = insertRecent([], await entry(replace("x", "y"), "x", "y", "1"));
    items = insertRecent(items, await entry(replace("p", "q"), "p", "q", "2"));
    assert.equal(items.length, 2, "content-blind hashing used to drop the second");
  });

  it("should replace (not duplicate) an entry when the same diff is run again", async () => {
    let items = insertRecent([], await entry(replace("x", "y"), "x", "y", "old", 1));
    items = insertRecent(items, await entry(replace("x", "y"), "x\n", "y\n", "new", 2));
    assert.equal(items.length, 1);
    assert.equal(items[0].meta.id, "new", "newest copy wins, with its text");
    assert.equal(items[0].aText, "x\n");
  });

  it("should keep each result paired with the text it was computed from", async () => {
    const e = await entry(replace("x", "y"), "x", "y", "1");
    assert.equal(e.result.hunks[0].lines[0].text, "x");
    assert.equal(e.aText, "x");
  });

  it("should keep newest first and cap the list", async () => {
    let items: ReturnType<typeof insertRecent> = [];
    for (let i = 0; i < MAX_RECENTS + 3; i++) {
      items = insertRecent(items, await entry(replace(`a${i}`, `b${i}`), `a${i}`, `b${i}`, String(i)));
    }
    assert.equal(items.length, MAX_RECENTS);
    assert.equal(items[0].meta.id, String(MAX_RECENTS + 2));
  });

  it("should derive previews from the first non-blank line, else from the diff", () => {
    const r = replace("from diff", "x");
    assert.equal(derivePreview("\n\n  first real\nsecond", r as any), "  first real");
    assert.equal(derivePreview("", r as any), "from diff");
    assert.equal(derivePreview("y".repeat(200), r as any)!.length, 80);
  });

  it("should load nothing from corrupt or foreign storage rather than crash", () => {
    assert.deepEqual(parseStored(null), []);
    assert.deepEqual(parseStored("{not json"), []);
    assert.deepEqual(parseStored(JSON.stringify({ a: 1 })), []);
    assert.deepEqual(parseStored(JSON.stringify([{ meta: {} }, null, 3])), []);
  });

  it("should round-trip stored history", async () => {
    const items = [await entry(replace("x", "y"), "x", "y", "1")];
    assert.deepEqual(parseStored(JSON.stringify(items)), items);
  });
});
