# JiffyDiffy

A desktop app for visualizing **text differences** with both **line-level** and **word-level** highlighting.  
Built with **Tauri + React + TypeScript** on the frontend, and **Rust** on the backend for fast diff computation.

---

## How It Works

The diffing is a two-stage process:

1. **Line-level diff (Rust – `engine.rs`)**
   - Uses the [`similar`](https://crates.io/crates/similar) crate (Myers / Patience).
   - Finds changed blocks of lines (**hunks**) with line numbers and context.
   - Optimized for large files.

   - Optional ignore-case / ignore-whitespace matching: lines are compared normalized, but always displayed as written.
   - Windows (`\r\n`) and Unix (`\n`) line endings are treated alike, and a missing final newline is not reported as a change.

2. **Word-level diff (TypeScript – `word-diff.ts`)**
   - Runs only on lines flagged as changed by the Rust stage.
   - Tokenizes into words + whitespace and marks insertions/deletions for fine-grained highlights.
   - Has a size limit: very long changed lines (e.g. minified code) get coarser highlights instead of freezing the UI.

3. **UI (React + Tauri)**
   - Paste text into **Before** and **After**, then press **Compare** (⌘↵ / Ctrl+Enter).
   - Each hunk is shown as a numbered **change** card, side by side: removed lines marked `−`, added lines marked `+`, with the changed words highlighted. **Show in editors** scrolls both sides to the change and highlights it.
   - The results header shows lines (or words) added, removed and unchanged, plus a similarity score, and steps through changes ("Change 1 of 3").
   - **Options:** ignore upper/lower case, ignore spaces and tabs, and how many lines of context to show around each change.
   - **History:** the last 5 comparisons, with their options, survive restarts. Open the panel from the clock button.
   - **Scroll together** keeps matching lines side by side while you scroll.
   - Compare is disabled when there is nothing new to compare, and the status line next to it says why.
   - Light and dark themes follow the system setting.

---

## System Flow

### Mermaid (GitHub-rendered)
```mermaid
flowchart TD
    A[Original text] --- B[New text]
    A --> C["engine.rs (line-level)"]
    B --> C
    C -->|Finds hunks| D["word-diff.ts (word-level)"]
    D --> E["UI Renderer (React/Tauri)"]
    E --> F["Side-by-side diff with line numbers + inline highlights"]
```

### ASCII (fallback)
```text
          ┌───────────────┐
 Original │               │ New
  text    │    Strings    │ text
          └───────┬───────┘
                  │
                  ▼
          ┌─────────────────┐
          │   engine.rs     │
          │   (line-level)  │
          └─────────────────┘
                  │
        Finds "hunks" (changed blocks of lines)
                  │
                  ▼
        ┌────────────────────┐
        │   word-diff.ts     │
        │   (word-level)     │
        └────────────────────┘
                  │
   Zooms in on changed lines: marks insertions/deletions
                  │
                  ▼
          ┌─────────────────┐
          │   UI Renderer   │
          │   (React/Tauri) │
          └─────────────────┘
                  │
        Side-by-side diff with line numbers + highlights
```

---

## Tech Stack

- **Frontend:** React (Vite), TypeScript (`word-diff.ts`), plain CSS
- **Backend:** Rust (Tauri commands), `similar` crate (`engine.rs`) exposed via `invoke()`
- **App shell:** [Tauri](https://tauri.app)

---

## Development

### Prerequisites
- Rust (stable)
- Node.js **22.18 or newer** (the test runner relies on its built-in TypeScript support)
- [pnpm](https://pnpm.io) 10 — the project's lockfile is `pnpm-lock.yaml`
- Tauri CLI deps (see Tauri docs)

### Run (dev)
```bash
pnpm install
pnpm tauri dev
```

### Test
```bash
pnpm test           # TypeScript scenarios (Node's built-in test runner, no extra deps)
pnpm test:rust      # Rust diff-engine scenarios (cargo test)
pnpm test:all       # both
```
The Rust suite includes a round-trip check: for hundreds of random input pairs, applying the
computed hunks to the original text must rebuild the new text exactly.
Both suites run in CI on every pull request (`.github/workflows/test.yml`).

### Build
```bash
pnpm tauri build
```
Output lands in `src-tauri/target/release/bundle/` (`macos/JiffyDiffy.app` and
`dmg/JiffyDiffy_<version>_aarch64.dmg`). Local builds target the machine's architecture
(Apple Silicon here) and are only ad-hoc signed, so on another Mac the first launch needs
right-click → **Open**.

### Working on the diff logic
See [`docs/diff-logic-review-20261211.md`](docs/diff-logic-review-20261211.md) for the
soundness review of the pipeline: known pitfalls, what was fixed, and what is still open.

---

## Recommended IDE Setup
- VS Code
- Tauri extension
- rust-analyzer

---

## Project Status
- ✅ Line-level diff in Rust
- ✅ Word-level highlights in TypeScript
- ✅ Test suites (TypeScript + Rust) running in CI
- ✅ Ignore-case / ignore-whitespace in the engine
- 🚧 UI controls for diff options (context lines, ignore-case/whitespace)
- 🚧 UI polish & perf

---

## License
MIT
