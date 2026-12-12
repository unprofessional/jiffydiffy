# JiffyDiffy — diff logic soundness review (2026-12-11)

> **Follow-up status (2026-12-11, same PR):** every defect below has been fixed, the Rust-side
> hypotheses were verified with cargo (all three confirmed), and the specified-but-unexecutable
> scenarios are now real tests. See [Resolution](#resolution) at the end. The original review is
> kept as written below for the record.

Scope: `src/features/diff/*`, `src/utils/*`, `src/services/diff.service.ts`, `src/components/DiffView.tsx`,
`src/state/recent-diffs.tsx`, `src/hooks/use-diff-run-lock.ts`, `src/App.tsx`,
`src-tauri/src/diff/*`, `src-tauri/src/commands.rs`.
Method: full read + executable probes against the real TS modules (Node 22 type stripping), now
promoted into a zero-dependency BDD suite under `tests/` (built-in `node:test` runner — no new
packages, runs offline; `npm test`). The original one-off probes (`docs/probes/`) were folded into
the suite and removed. Rust reviewed statically — no cargo/rustc on the review host and no network to
fetch the `similar` crate.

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
- The whole Rust crate could not be compiled on the review host (no cargo/rustc, no registry
  cache). *(Resolved in follow-up: compiled and tested on a machine with cargo — see below.)*

## Test coverage assessment

**At review time: no tests existed** — no test script, no framework, no `*.test.*` files, no
`#[cfg(test)]` modules, no fixtures. That was the single largest soundness risk in the repo,
because the confirmed defects are exactly the kind a handful of cheap tests would have caught.

**Scaffolded same day (2026-12-11):** a zero-dependency BDD suite under `tests/`, built on Node's
built-in test runner (`node:test` + `node:assert`) with TypeScript type stripping — no new
packages, runs fully offline. `npm test` (or `node --test tests/*.test.ts`); requires Node >=
22.18 for flag-free stripping (on 22.6–22.17 pass `--experimental-strip-types`).

Current result: **22 scenarios — 17 pass, 4 fail, 1 todo.** The 4 failures are intentional: they
are executable documentation of confirmed defects and flip green when the fixes land. The todo is
the one scenario that would reproduce defect 7 (renderer hang) if executed.

| File | Scenarios | Pins down |
|---|---|---|
| `tests/diff-hash.test.ts` | 4 (2 fail) | defect 1 — content/op-blind fingerprint; position + stability pass |
| `tests/line-map.test.ts` | 7 (1 fail) | defect 3 — invertMap off-by-one; forward map, equal-line round-trip, clamping, null identity pass |
| `tests/word-diff.test.ts` | 6 (1 fail, 1 todo) | defect 6 — empty tokens; conservation, brute-force LCS oracle, determinism pass; defect 7 as todo |
| `tests/align.test.ts` | 5 (0 fail) | reference alignment contract (module is currently dead code — DiffView inlines its own copy) |

Known cosmetic issue: editors flag `node:test` / `node:assert/strict` as unresolvable until
`@types/node` joins devDependencies (needs network). Build unaffected — tsconfig includes only
`src`. Note `npm test` exits non-zero while the defect-documenting failures stand; that is the
expected state until the fixes land.

### Still uncovered — specified as BDD scenarios, not executable offline

Rust engine (write as `#[cfg(test)]` in `src-tauri/src/diff/` once cargo is available):

- **Round-trip oracle (the big one):** Given any (A, B), applying hunk lines to A reconstructs B
  (equal+delete = A region, equal+insert = B region, per hunk, with context). Catches
  engine-level regressions whatever the algorithm.
- **Defect 4 (ignore_whitespace):** Given a multi-line document, When diffed with
  ignore_whitespace=true, Then line structure survives — currently normalize() collapses `\n` and
  the whole file becomes one line (diff degenerates to all-or-nothing).
- **Defect 4b (display):** Given ignore_case=true and a case-only change, Then the diff registers
  AND renders the original casing — currently normalised text would be displayed.
- **Defect 5 (a_start fallback):** Given a mid-file pure insert with context_lines=0, Then the
  hunk's a_start is the true A position, not the `unwrap_or(1)` fallback.
- **Defect 10 (empty file):** Given a 0-byte file via path diff, Then the result is "all
  inserted", not an mmap EINVAL read error.
- **CRLF:** Given CRLF-terminated input, Then no line text carries a trailing `\r`.
- **Timeout:** Given input exceeding the 1.5s budget, Then the expiry behaviour is asserted
  explicitly (whatever `similar` does — coarse fallback vs partial diff).
- **Engine edges:** identical inputs → 0 hunks; one side empty → pure insert/delete; both empty;
  insert/delete/replace at start, middle, end; no trailing newline; Unicode (emoji, combining
  marks, RTL); hunk merging at the 2×context boundary; exact a_start/b_start values.

App level (needs React deps — vitest + React Testing Library or similar):

- **Defect 2 (stale recents):** Given a fresh session, When the first diff runs, Then the history
  entry contains that run's result. Given two runs over different text, Then the later entry's
  hunks match the later entry's text.
- **Defect 1 × recents:** Given two genuinely different diffs with identical hunk shape, Then both
  survive de-duplication in history.
- **Run lock:** Given a failed run, Then Run is not locked behind an edit (product decision to
  confirm).
- **Defect 9 (UX):** Given identical text in both panes, Then the user sees a "no differences"
  state, not a dead button with a misleading tooltip.

## Suggested fix order

1. diff-hash field names + version tag (5-line fix, unblocks recents integrity).
2. App.tsx stale-closure recents path (delete the duplicate path).
3. invertMap run-reversal (small, fixes scroll-sync highlights).
4. Make the 4 failing scenarios in `tests/` green — the harness already exists (zero-dep
   `node:test`; migrate to vitest later if desired). The Rust round-trip oracle stays unwritten
   until cargo is available.
5. normalize() rework when/unless options UI is planned; a_start fallback guard; word-diff budget.

## Resolution

Follow-up on the same branch. Toolchain was available this time, so the "Unverified" Rust items
were probed against the original engine before fixing:

| Probe on original engine | Result |
|---|---|
| CRLF input `"x\r\ny\r\n"` | line text `"x\r"`, `"y\r"` — **confirmed** `\r` residue |
| `normalize("a\nb\nc\n", ignore_whitespace)` | `"a b c"` — **confirmed** one-line collapse |
| mid-file insert, `context_lines = 0` | `a_start = 1` (true position 3) — **confirmed** defect 5 |

### Fixes

| # | Defect | Fix |
|---|---|---|
| 1 | content-blind hash | `stableSerialize` hashes `[op, text]`; payload carries `v: DIFF_HASH_VERSION`; storage key bumped to `v3` |
| 2 | stale-closure recents | App's duplicate path deleted. `runDiff` records history once with the fresh result and the text it was computed from, and returns the result |
| 3 | `invertMap` off-by-one | `buildLineMapAtoB` treats each change block order-independently and pairs the k-th delete with the k-th insert (same pairing as the view), so the inverse is correct without re-ordering |
| 4 | `ignore_whitespace` / `ignore_case` | Engine diffs per-line *keys* (`capture_diff_slices_deadline` over normalized lines) but emits original text. Whitespace collapse is within a line; case folding is Unicode `to_lowercase` |
| 5 | `a_start` fallback | starts come from each group's first op ranges (`old_range().start + 1`) — no fallback |
| 6 | empty word tokens | tokenizer drops empty strings |
| 7 | unbounded word DP | common prefix/suffix trimmed first (exact), then a 2M-cell budget on a flat `Uint32Array`; over budget the middle is marked wholesale and `exact: false` |
| 8 | "phantom" last line | **Kept, by design:** totals are in editor (textarea) line coordinates, where a trailing `\n` really is a scrollable empty line. Documented at the call site |
| 9 | run-gate UX | tooltip states the actual reason (empty / identical / unchanged since last run); lock is set only after a *successful* run and is derived state, so failed runs stay retryable and reset/history-open can't desync it. `DiffView` shows "No differences." for a zero-hunk result |
| 10 | empty-file path diff | 0-byte files short-circuit to empty text before mmap; the `unwrap()`s in `diff_text` are gone |
| — | dead `align-side-by-side.ts` | now the single pairing implementation, used by `DiffView` and the Writer stats |

### Found in follow-up (not in the original review)

- **Split entry points.** `lib.rs::run()` registered only the template `greet` command, while
  `main.rs` built its own app, compiling a second copy of `diff`/`commands` and never registering
  `tauri-plugin-opener` (granted in `capabilities/default.json`). `main` now calls
  `jiffydiffy_lib::run()`, which registers the diff commands and the plugin. (The mobile entry
  point previously had no diff commands at all.)
- **`"histogram"` algorithm** was allowed by the TS options type but rejected by Rust serde.
  Removed from the type, which now notes it must mirror `types.rs`.
- **Writer stats** paired only an adjacent delete/insert line pair, so multi-line replacements
  were word-diffed against the wrong partner, and "unchanged" counted whitespace tokens while
  added/removed counted words. Now uses the shared row pairing and counts words throughout
  (Unicode-aware). Extracted to `features/diff/stats.ts`.
- **History load race.** The load effect and the persist effect ran in the same commit; the
  persist effect wrote `[]` before the loaded items rendered. Now uses a lazy initial state, and
  stored data is validated (`parseStored`) instead of trusted.
- **Duplicate runs** now *replace* the older entry (fresh timestamp and text) instead of being
  silently dropped.
- **Stale collapse state** in `DiffView` (keyed by hunk index) carried over into the next result;
  it now resets when the result changes.
- **CRLF vs LF** with identical content is no longer reported as a whole-file change. A missing
  final newline is likewise not a change (lines carry no terminators, so it couldn't be shown).

### Tests

- `npm test` — **56 TS scenarios, all passing** (was 22: 17 pass / 4 fail / 1 todo). New files:
  `stats`, `recent-diffs`, `run-gate`; the defect-7 todo is now three executed scenarios.
  Pure logic was pulled out of hooks (`recent-diffs-store.ts`, `run-gate.ts`, `sameRun`) so it is
  testable without React.
- `npm run test:rust` — **20 Rust scenarios** in `src-tauri/src/diff/tests.rs`, including the
  round-trip oracle (400 seeded random pairs × 2 algorithms × 3 context sizes: applying the hunks to
  A must reconstruct B, and every header must match its lines), CRLF, ignore options, exact
  starts at context 0, hunk merging, Unicode, and the empty / missing / binary file paths.
- `.github/workflows/test.yml` runs both suites on every PR and on pushes to `develop`/`master`.
  Before this, no CI ran tests at all.

### Still open

- **Timeout behaviour** (1.5 s deadline) is not asserted: a test would need a reliably slow input
  and would be timing-sensitive. `similar` documents that it returns a coarser but valid diff at
  the deadline, and the round-trip oracle holds for any valid diff.
- **App-level (React) tests** were not added. The logic they would exercise now lives in pure
  modules that are tested; the remaining wiring was checked by hand in a browser with the Tauri
  IPC stubbed (render, stats, run lock, history persistence across reload). Adding vitest + RTL is
  worth it once there is more UI behaviour.
- **No options UI** yet. The engine now handles `ignore_case` / `ignore_whitespace` correctly, so
  wiring toggles is safe. Pass the options to `makeDiffHash` and to the run lock's `options` when
  you do.
