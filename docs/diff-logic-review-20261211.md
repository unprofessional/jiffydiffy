# JiffyDiffy — diff logic soundness review (2026-12-11)

Scope: `src/features/diff/*`, `src/utils/*`, `src/services/diff.service.ts`, `src/components/DiffView.tsx`,
`src/state/recent-diffs.tsx`, `src/hooks/use-diff-run-lock.ts`, `src/App.tsx`,
`src-tauri/src/diff/*`, `src-tauri/src/commands.rs`.
Method: full read + executable probes against the real TS modules (node v22 `--experimental-strip-types`,
probe at `docs/probes/diff-logic-probes.ts` — run from the repo root:
`node --experimental-strip-types docs/probes/diff-logic-probes.ts`). Rust reviewed statically — no cargo/rustc
on yharnam and no network to fetch the `similar` crate.

## Verdict

The core line-diff pipeline (Rust `similar` engine → hunk wire format → TS alignment/mapping) is
structurally sound and the forward path is correct. But the recent layer built on top of it in the
last round of work (commits b6af9df / 7aa7180 era: diff-hash, run-lock, recents) contains two
confirmed defects that break its stated purpose, and the "ignore whitespace/case" options are
latent-broken beneath a UI that doesn't expose them. **Test coverage: zero — no framework, no test
files, no Rust `#[cfg(test)]`.**

## Confirmed defects (probed on real code)

### 1. HIGH — diff hash is blind to line content (`src/utils/diff-hash.ts:27`)

`stableSerialize` compresses each line to `[ln.t, ln.s]`, but the wire format from Rust serde is
`{op, text}` (types.rs:40). Both fields are `undefined` → every line serializes as `[null,null]`.
The hash therefore depends only on hunk headers (`a_start/a_lines/b_start/b_lines`) and options —
never on line text or ops.

Probe result:
```
FAIL  hash: different line CONTENT must differ  h1==h2 (cefefce3ecf239c2...)
PASS  hash: different hunk header must differ
PASS  hash: deterministic for same input
```

Impact: `recent-diffs.tsx:90` de-dupes by hash → two genuinely different diffs with the same hunk
shape (e.g. one-word edits on the same lines) collide, and the second is silently dropped from
history. The "stateful hashes" feature cannot do its job. Note `recent-diffs.tsx:96-100` already
defends against `.text` vs `.s` ambiguity in the preview code — the hash was never updated.

Fix: `[ln.op, ln.text]` (and keep a version tag in the payload so old localStorage hashes don't
collide with new ones).

### 2. HIGH — recents stored from a stale closure (`src/App.tsx:54-81`)

```ts
const onRun = async () => {
  await runDiff();        // sets `diff` via setState (new render)
  noteRun({ left, right });
  if (diff) { ... addRecent({ result: diff, ... }) }   // `diff` = PRE-RUN value
};
```

`diff` is the render-scope binding captured when `onRun` was created; the `setState` inside
`runDiff` never mutates it. Consequences:
- First run: `diff === null` → nothing added via this path.
- Later runs: the PREVIOUS run's result is stored paired with the CURRENT text — reopening that
  history entry shows hunks that don't correspond to the text (openFromHistory restores both).

Certain by React closure semantics; not runtime-verified (app cannot run offline — no node_modules,
no network).

Compounding: `use-diff-app.ts:47-52` ALSO calls `add()` inside `runDiff` with the fresh result and
different labels ("Before"/"After" vs App's "Original"/"New"). Two uncoordinated recents paths
race on hash computation; the content-blind hash (defect 1) makes the de-dupe behaviour erratic —
sometimes masking the double-add, sometimes dropping the fresh result.

Fix: delete one path (keep `use-diff-app`'s, which has the fresh result), or have `runDiff` return
the result and use it in App.

### 3. MEDIUM — `invertMap` off-by-one on replaced lines (`src/features/diff/line-map.ts:47-62`)

`invertMap` swaps a_start↔b_start and insert↔delete but keeps the line order, producing a
non-canonical flipped hunk. For a mid-file replace, the B-side inserted line maps to A-line+1
instead of the replaced line's position.

Probe (A=[x,y,w], B=[x,z,w], engine-order hunk [equal,delete,insert,equal]):
```
PASS  fwd map: A line1 (y) -> B line1 (z's slot)
FAIL  inv map: B line1 (z) -> A line1 (y's slot)  got 2 (expect 1)
PASS  inv map: B line2 (w) -> A line2 (w)
PASS  inv map (end-of-file): B line1 (z) -> A line1 (y)   <- clamp masks it at file end
```

Impact: right→left scroll-sync (`use-scroll-sync` via `mapBtoA`) highlights one line below the
replaced line for inserted lines. Forward map is correct because the engine emits delete-before-insert.
Fix: reverse the delete/insert sub-runs when building the flipped hunk (canonical B→A order).

### 4. MEDIUM (latent) — `ignore_whitespace` destroys line structure (`src-tauri/src/diff/engine.rs:8-23`)

`normalize()` collapses every whitespace run — including `\n` (`char::is_whitespace('\n')` is true)
— to a single space. With the option on, the whole document becomes ONE line and the line diff
degenerates to all-or-nothing. Additionally, hunk line text is taken from the NORMALIZED text, so
case/whitespace-insensitive diffs would DISPLAY lowercased/collapsed content instead of the
originals.

Currently unreachable from the UI (no options UI exists — Controls.tsx is Reset+Run only; the app
always sends patience / false / false / context 2), but the option is live on the wire protocol:
`cmd_diff_text` accepts any `DiffOptions`, and the TS `DiffOptions` type exposes it. The moment
someone wires a toggle, this ships broken.

Fix direction: normalize per-line (trim + collapse within lines), keep line splitting; diff on
normalized text but render original text (similar supports custom iterators for match-only
normalisation). `ignore_case` is also `to_ascii_lowercase` — no Unicode case folding.

### 5. LOW (latent) — hunk start fallback (`engine.rs:68-73`)

`a_start`/`b_start` fall back to `1` when the group's first op has no old/new index (Insert has no
old index; Delete has no new index). With `context_lines >= 1` grouped_ops puts context Equal ops
first except at true file boundaries, where 1 is correct. With `context_lines = 0` (API-reachable;
TS type allows it), a mid-file insert-first hunk reports `a_start = 1` — wrong header numbers and
wrong scroll target. Not reachable from the current UI (hardcodes context 2).

### 6. LOW — word-diff tokenizer emits empty tokens (`src/utils/word-diff.ts:3`)

`" a".split(/(\s+)/)` → `["", " ", "a"]`: empty-string tokens at leading/trailing whitespace.
They compare equal to each other, inflating LCS counts by edge artifacts. Probe confirmed.
Rendering impact nil; count/behaviour impact cosmetic.

### 7. LOW — word-diff has no size budget (`word-diff.ts:10-17`)

Full O(m·n) DP matrix per replaced line pair, on the UI thread, with no guard. A minified single
line (~30k tokens) → ~10^9 cells → freeze/OOM. The Rust side has a 1.5s timeout; the TS word-level
pass has nothing. Minified files are a realistic input for a code-diff tool.
Also note `aTokens`/`bTokens` are NOT index-aligned across sides — DiffView's usage (each side
rendered independently) is correct, but any future consumer pairing by index would misalign.

### 8. LOW — phantom last line in totals (`use-diff-app.ts:34-35`)

`left.split("\n").length` counts an extra empty line when text ends with "\n". Scroll-sync totals
are off by one at the tail; clamped, cosmetic.

### 9. UX — no "identical input" feedback; misleading tooltip

`canRunDiff` (use-diff-app.ts:91) disables Run when either side is blank or both are identical —
the user gets a dead button and no "no differences" state. Controls.tsx:29 shows "No changes since
last run" whenever disabled && !loading, which is also wrong for empty/identical panes. Also:
`noteRun` locks after a FAILED run too (runDiff swallows its own errors), forcing an edit before
retry.

### 10. LOW — empty-file path diff errors (`src-tauri/src/diff/file_io.rs:23`)

`Mmap::map` on a 0-byte file fails (mmap len 0 → EINVAL) → `cmd_diff_paths` against an empty file
returns a read error instead of "everything inserted". The paste-text path (`load_string_as_text`)
is unaffected. The `unwrap()` in mod.rs:15-16 is safe today (load_string_as_text always returns
Some) but is one refactor away from a panic.

## What is sound (verified or read-clean)

- Rust hunk construction: a_lines/b_lines counting, op mapping, context grouping — correct.
- Forward line map (buildLineMapAtoB): probed correct, including multi-hunk deltas and clamping.
- wordDiff LCS: token conservation + LCS consistency probed over 8 cases; deterministic backtrack.
- DiffView pairing: line conservation + independent a/b numbering probed; handles both
  delete-first and insert-first orders, multiple replace blocks.
- file_io encoding path (BOM sniff, encoding_rs fallback, 8KB binary sniff): reasonable.
- Run-lock mechanics (use-diff-run-lock): string-equality approach sound for its purpose.
- `align-side-by-side.ts` is DEAD CODE — DiffView.tsx re-implements the same logic inline.
  Currently they agree; they will drift. Delete one.

## Unverified (offline constraints — do not treat as clean)

- `similar` timeout(1500ms) expiry behaviour (coarse fallback vs partial diff) — needs a runtime
  probe on a machine with the crate.
- CRLF handling: if similar's line iterator retains `\r`, `strip_suffix('\n')` leaves `"abc\r"`
  residue in line text (invisible chars, word-diff noise). Likely; unconfirmed.
- The whole Rust crate could not be compiled here (no cargo/rustc on yharnam, no registry cache).
  It evidently compiles on mads's Mac (target/ artifacts existed pre-cleanup).

## Test coverage assessment

**There are no tests.** No test script in package.json, no vitest/jest config, no `*.test.*` /
`*.spec.*` files, no `#[cfg(test)]` modules, no fixtures. The question "do the tests provide proper
scenario coverage" currently answers itself — and that is the single largest soundness risk in the
repo, because the two HIGH defects above are exactly the kind that a handful of cheap property
tests would have caught.

Minimum scenario set worth writing (vitest for TS; `#[cfg(test)]` + property loop for Rust):

1. **Round-trip oracle (the big one):** for random/handbuilt (A, B), applying hunk lines to A
   reconstructs B (equal+delete = A region, equal+insert = B region, per hunk, with context).
   Catches engine-level regressions no matter the algorithm choice.
2. Engine edges: identical inputs → 0 hunks; one side empty → pure insert/delete; both empty;
   insert/delete/replace at start, middle, end; no trailing newline; CRLF (assert no `\r` residue);
   Unicode (emoji, combining marks, RTL); hunk merging at the 2×context boundary; exact
   a_start/b_start values; timeout behaviour asserted explicitly.
3. Options: case-only and whitespace-only changes register as equal AND the rendered text preserves
   the original casing/spacing (would catch defect 4 immediately).
4. Maps: for every equal line, `invert(forward(i)) === i` (would catch defect 3); multi-hunk
   cumulative deltas; clamp at boundaries; null-diff identity.
5. wordDiff: brute-force LCS length as external oracle on small inputs; token conservation;
   empty/whitespace-only/single-token/repeated-token inputs; a size-budget assertion (defect 7).
6. Hash: content sensitivity, op sensitivity, hunk-order sensitivity, option sensitivity,
   stability across calls (would catch defect 1); versioned payload so stale localStorage hashes
   don't collide.
7. App-level: recents entry stores the FRESH result (would catch defect 2); two different diffs
   both survive de-dupe; failed run does not lock (if that's the intended behaviour).

## Suggested fix order

1. diff-hash field names + version tag (5-line fix, unblocks recents integrity).
2. App.tsx stale-closure recents path (delete the duplicate path).
3. invertMap run-reversal (small, fixes scroll-sync highlights).
4. Test harness (vitest) + round-trip oracle + the probes from this review as regression tests.
5. normalize() rework when/unless options UI is planned; a_start fallback guard; word-diff budget.
