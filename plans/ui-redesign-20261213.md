# UI redesign: plain language, less chrome

Status: **proposal, awaiting design review**. No code or styles have changed yet.

## Goal

The UI was generated in 2025 and leans on emoji icons and diff-tool jargon ("hunk", `A:1,4 B:1,4`). This pass should let someone who has never used a diff tool understand every control, while keeping the screen dense and the look minimal.

Principles:

1. **Say what it does.** Every control has a plain-word label or a tooltip that explains it. No jargon, no emoji.
2. **Controls sit next to what they act on.** Compare sits under the editors. Stats and change navigation sit on the results.
3. **Spend pixels on text.** No permanent chrome that only shows unexplained numbers.
4. **Explain disabled states.** A greyed-out button always comes with a reason in words.
5. **Don't rely on colour alone.** Added and removed lines also carry `+` and `−` marks. Light and dark themes both work.

## What's wrong today

Seen in the running app on develop (`7c6a3e2`), dark and light mode, empty and with a result.

| # | Problem | Where |
|---|---|---|
| 1 | Emoji used as icons: 🏠 🕘 🧹 in the sidebar and 🔗 on each editor | `Sidebar.tsx`, `EditorHeader.tsx` |
| 2 | Jargon in the results: `hunk 1 — A:1,4 B:1,4` | `DiffView.tsx` |
| 3 | Stats are unlabelled coloured pills (`+2 −1 6 • 67%`), with labels only in tooltips | `TopBar.tsx` |
| 4 | "Coder / Writer" doesn't say it switches between counting lines and counting words | `TopBar.tsx` |
| 5 | The collapsed sidebar takes 64px permanently and shows bare numbers ("2", "1") that are actually change counts | `Sidebar.tsx` |
| 6 | Every history entry is titled "Original → New", which is the same for all entries | `Sidebar.tsx` |
| 7 | "Dashboard" heading with a house icon, though there is no dashboard | `Sidebar.tsx` |
| 8 | ← / → change buttons are duplicated on both editors | `EditorHeader.tsx` |
| 9 | After a run, "Run Diff" greys out with no visible reason (the reason is only in a tooltip) | `Controls.tsx` |
| 10 | The change header wraps onto three lines (collapse arrow, title, "Jump") | `DiffView.tsx`, `diff.css` |
| 11 | Result line numbers run into the text (`1The quick…`) | `diff.css` |
| 12 | **Light mode is broken:** `.app-shell` hard-codes `background: #0b0e12`, so the title and labels disappear. The highlight.js theme is always dark (`github-dark-dimmed`), even over white editors | `app-shell.css`, `AppShell.tsx` |
| 13 | Ignore case, ignore whitespace and context lines are supported by the engine but can't be set from the UI (context is hard-coded to 2) | `use-diff-app.ts`, `diff.service.ts` |

## Terminology

| Current | Proposed |
|---|---|
| Original / New | **Before / After** |
| Run Diff | **Compare** (⌘↵ / Ctrl↵) |
| Diffing… | Comparing… |
| Reset | **Clear** |
| hunk 1 — A:1,4 B:1,4 | **Change 1** · Lines 1–4 → 1–4 |
| Expand / Collapse hunk | Expand / Collapse change |
| Jump | **Show in editors** |
| 🔗 (link scroll) | **Scroll together** (checkbox) |
| ← → on each editor | A single **‹ Change 1 of 2 ›** stepper on the results |
| Coder / Writer | **Count: Lines \| Words** |
| `+2` `-1` `6` `67%` | +2 added · −1 removed · 6 unchanged · 67% similar |
| S / M / L | Two **A** buttons: smaller and larger text (the keyboard shortcuts stay) |
| (unlabelled select) Plain Text | **Highlighting:** Plain text |
| 🏠 Dashboard / 🕘 Recent Diffs | **History** panel, opened from a clock icon in the toolbar |
| Original → New / preview \| preview | First line of the Before text, then "2 changes · Today, 1:46 PM" |
| 🧹 Clear history | Clear history (text button at the bottom of the panel) |
| Run a diff to see changes here. | Differences will appear here. |
| No differences. | No differences. (unchanged) |

## Layout

```
┌──────────────────────────────────────────────────────────────────────────┐
│ [⟲] JiffyDiffy                         Highlighting [Plain text ▾] [A][A] │  48px toolbar
├──────────────────────────────────────────────────────────────────────────┤
│ ┌ Before ───────────── 10 lines ┐  ┌ After ────────────── 11 lines ┐     │
│ │ 1  The quick brown fox        │  │ 1  The quick brown fox        │     │  editors
│ │ 2  jumps over the lazy dog.   │  │ 2  leaps over the lazy dog.   │     │
│ └───────────────────────────────┘  └───────────────────────────────┘     │
│ [Compare ⌘↵] [Clear]  Up to date. Edit either side…  ☑ Scroll together [Options ▾] │
├──────────────────────────────────────────────────────────────────────────┤
│ 2 changes  +2 added  −1 removed  6 unchanged  67% similar  Count [Lines|Words] │
│                                           [‹] Change 1 of 2 [›] [Collapse all] │
│ ┌ ▾ Change 1   Lines 1–4 → 1–4                         Show in editors ┐ │
│ │  1   The quick brown fox          │  1   The quick brown fox         │ │
│ │  2 − jumps over the lazy dog.     │  2 + leaps over the lazy dog.    │ │
│ └──────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────┘
```

- **Toolbar (48px, one row):** History button, app name, Highlighting select, text-size buttons. Stats and the Coder/Writer toggle move out of the toolbar.
- **History:** a 320px panel that slides over the app from the left and closes with ✕, Esc or a click outside. It replaces the permanent sidebar, so the editors get the full window width.
- **Action row:** Compare (primary) and Clear, then a status line in plain words, then Scroll together and Options on the right.
  - Status strings: "Add text to both sides to compare." / "Up to date. Edit either side to compare again." / "Comparing…" / the error message.
- **Results header:** the change count and labelled stats, the Lines/Words switch, the Change N of M stepper, and Collapse all.
- **Change cards:** a single 32px header row (chevron, "Change N", line ranges, "Show in editors"). Rows have a line-number column, a `+`/`−` column and the text. Pure insertions or deletions show a hatched empty cell on the other side.
- **Options menu (new):** Ignore upper/lower case, Ignore spaces and tabs, Lines of context around changes (0–5, default 2). These map onto the existing `DiffOptions`. Changing an option counts as a new run for the run lock, which `sameRun` already handles.

## Visual

- One neutral palette per theme with a single blue accent. Diff red and green are kept, with `+`/`−` marks added.
- 6px control radius, 8px panel radius, 1px borders, no shadows except on floating panels (History, Options).
- Line icons (inline stroke SVG) replace every emoji.
- Fix light mode: drop the hard-coded shell background and route every colour through `tokens.css`. Load the highlight.js theme per colour scheme (`github` for light, `github-dark-dimmed` for dark).

## Mockups

Three screens were mocked up: results after Compare (dark), first launch with the Options menu open (dark), and the History panel open (light). The mockup canvas is private to the repo owner, so ask them for access. The ASCII layout above and the tables in this brief are the reference for review.

## Scope

In scope: wording, layout, icons, light-mode fix, the Options menu, and moving history into a slide-over panel.

Out of scope: changes to the diff engine, opening files from disk (`cmd_diff_paths` exists but has no UI; that's a separate proposal), and keyboard shortcuts beyond ⌘↵ for Compare.

## Files likely touched

`TopBar.tsx`, `Controls.tsx`, `DiffView.tsx`, `Editor/EditorHeader.tsx`, `Sidebar/Sidebar.tsx` (to become a History panel), `Layout/AppShell.tsx`, `App.tsx`, `Icons.tsx`, `use-diff-app.ts` (options state), `recent-diffs-store.ts` (labels; the stored format is unchanged), and all of `src/styles/`.

`STORAGE_KEY` for recents stays at `v3`, because only how entries are displayed changes.

## Acceptance

- None of these strings appear anywhere in the UI: "hunk", "diff" (except the product name), `A:`/`B:` ranges, or emoji.
- Every control has a visible label, or an `aria-label` plus a tooltip if it's icon-only.
- Light and dark themes both pass a 4.5:1 text-contrast check.
- Everything fits without horizontal scroll at a 1024px-wide window.
- Existing tests stay green (`pnpm test:all`). Add tests for any new pure logic (options → `DiffOptions` mapping, history entry labels).

## Open questions for review

1. "Before / After" or "Original / Changed"?
2. Should the Options menu ship in this pass, or as a follow-up?
3. History as a slide-over panel, or as a narrower docked panel that can be pinned open?
4. Should "Show in editors" scroll only, or also briefly highlight the lines (the current hover band)?
