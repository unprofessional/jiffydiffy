// src/components/DiffView.tsx
// Results: a summary header (change count, stats, Lines/Words, stepper,
// Collapse all) and one card per change.
import { useEffect, useMemo, useRef, useState, type JSX } from "react";
import type { DiffResult } from "../types/diff";
import type { Compared } from "../features/diff/use-diff-app";
import { wordDiff, type WordDiffOptions } from "../utils/word-diff";
import { alignHunk } from "../features/diff/align-side-by-side";
import { computeCoderStats, computeWriterStats } from "../features/diff/stats";
import { hunkGhostRanges, type GhostRange } from "../features/diff/ghost-bands";
import { changeCountLabel, changeRangeLabel } from "../features/diff/labels";
import { Tokens } from "./Tokens";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "./Icons";

type HoverPayload = {
  index: number | null;
  a: GhostRange | null;
  b: GhostRange | null;
};

type CountBy = "lines" | "words";

export function DiffView({
  diff,
  compared = null,
  currentIndex = 0,
  onStep,
  onShowInEditors,
  onHoverHunk,
}: {
  diff: DiffResult | null;
  /** What `diff` was made from: Before text and Compare options. */
  compared?: Compared | null;
  currentIndex?: number;
  /** Prev/next stepper: move to change `index`. */
  onStep?: (index: number) => void;
  /** "Show in editors" on a change card. */
  onShowInEditors?: (index: number) => void;
  onHoverHunk?: (opts: HoverPayload) => void;
}) {
  const [countBy, setCountBy] = useState<CountBy>("lines");
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  // Collapse state is per change index, so it must not leak into a new result.
  const [collapsedFor, setCollapsedFor] = useState(diff);
  if (collapsedFor !== diff) {
    setCollapsedFor(diff);
    setCollapsed({});
  }

  // Words match the way the engine matched lines for this result.
  const ignoreCase = compared?.options.ignoreCase ?? false;
  const ignoreWhitespace = compared?.options.ignoreWhitespace ?? false;
  const wordOpts = useMemo<WordDiffOptions>(
    () => ({ ignoreCase, ignoreWhitespace }),
    [ignoreCase, ignoreWhitespace],
  );
  const aText = compared?.aText;

  // Alignment + word diffs depend only on the result. Memoize them so
  // re-renders (collapse toggles, hover, active change) don't rerun the DP.
  const aligned = useMemo(
    () => (diff?.hunks ?? []).map((h) =>
      alignHunk(h).rows.map((row) => ({
        ...row,
        words: row.left?.op === "delete" && row.right
          ? wordDiff(row.left.text, row.right.text, wordOpts)
          : null,
      })),
    ),
    [diff, wordOpts],
  );

  const stats = useMemo(
    () => (countBy === "lines"
      ? computeCoderStats(diff, aText)
      : computeWriterStats(diff, aText, wordOpts)),
    [countBy, diff, aText, wordOpts],
  );

  // Keep the active card in view when stepping through changes.
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    cardRefs.current[currentIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [currentIndex]);

  if (!diff) return <p className="results-empty">Differences will appear here.</p>;

  const total = diff.hunks.length;
  if (total === 0) {
    return <p className="results-empty">No differences. Both sides match.</p>;
  }

  const allCollapsed = diff.hunks.every((_, i) => collapsed[i]);
  // Lines mode reads "+2 added"; Words mode needs the unit: "+1 word added".
  const n = (v: number) => (countBy === "lines" ? `${v}` : `${v} ${v === 1 ? "word" : "words"}`);

  const cards = diff.hunks.map((h, hi) => {
    const rows: JSX.Element[] = aligned[hi].map(({ left, right, words }, ri) => {
      const key = `h${hi}-${ri}`;
      if (left?.op === "equal" && right) {
        return (
          <div key={key} className="row">
            <span className="num">{left.ln}</span>
            <span className="sign" />
            <span className="text">{left.text || " "}</span>
            <span className="num">{right.ln}</span>
            <span className="sign" />
            <span className="text">{right.text || " "}</span>
          </div>
        );
      }
      if (left && right && words) {
        // Changed line: highlight the words that differ
        return (
          <div key={key} className="row">
            <span className="num del">{left.ln}</span>
            <span className="sign del" aria-label="removed">−</span>
            <span className="text del"><Tokens tokens={words.aTokens} /></span>
            <span className="num ins">{right.ln}</span>
            <span className="sign ins" aria-label="added">+</span>
            <span className="text ins"><Tokens tokens={words.bTokens} /></span>
          </div>
        );
      }
      if (left) {
        return (
          <div key={key} className="row">
            <span className="num del">{left.ln}</span>
            <span className="sign del" aria-label="removed">−</span>
            <span className="text del">{left.text || " "}</span>
            <span className="num gap" />
            <span className="sign gap" />
            <span className="text gap" />
          </div>
        );
      }
      return (
        <div key={key} className="row">
          <span className="num gap" />
          <span className="sign gap" />
          <span className="text gap" />
          <span className="num ins">{right!.ln}</span>
          <span className="sign ins" aria-label="added">+</span>
          <span className="text ins">{right!.text || " "}</span>
        </div>
      );
    });

    const isCollapsed = !!collapsed[hi];
    const { a, b } = hunkGhostRanges(h);
    const emitHover = (enter: boolean) =>
      onHoverHunk?.({ index: enter ? hi : null, a: enter ? a : null, b: enter ? b : null });

    return (
      <section
        key={`change-${hi}`}
        ref={(el) => { cardRefs.current[hi] = el; }}
        className="change"
        data-active={currentIndex === hi || undefined}
        aria-label={`Change ${hi + 1}`}
        onMouseEnter={() => emitHover(true)}
        onMouseLeave={() => emitHover(false)}
      >
        <div className="change-head">
          <button
            type="button"
            className="icon-btn icon-btn-quiet icon-btn-sm"
            onClick={() => setCollapsed((m) => ({ ...m, [hi]: !m[hi] }))}
            aria-expanded={!isCollapsed}
            aria-label={`${isCollapsed ? "Expand" : "Collapse"} change ${hi + 1}`}
          >
            <ChevronDownIcon size={12} className={isCollapsed ? "rot-90" : undefined} />
          </button>
          <span className="change-title">Change {hi + 1}</span>
          <span className="change-range">{changeRangeLabel(h)}</span>
          <div className="spacer" />
          <button type="button" className="text-btn" onClick={() => onShowInEditors?.(hi)}>
            Show in editors
          </button>
        </div>
        {!isCollapsed && <div className="change-body mono">{rows}</div>}
      </section>
    );
  });

  return (
    <div className="results">
      <div className="results-head">
        <h2 className="results-count">{changeCountLabel(total)}</h2>
        <span className="stat stat-add">+{n(stats.added)} added</span>
        <span className="stat stat-del">−{n(stats.removed)} removed</span>
        <span className="stat">{n(stats.unchanged)} unchanged</span>
        <span className="stat" title="How much of the text is the same on both sides">
          {stats.similarityPct}% similar
        </span>

        <div className="field">
          <span className="field-label" id="count-by-label">Count</span>
          <div className="segmented" role="group" aria-labelledby="count-by-label">
            <button
              type="button"
              className="seg"
              aria-pressed={countBy === "lines"}
              onClick={() => setCountBy("lines")}
            >
              Lines
            </button>
            <button
              type="button"
              className="seg"
              aria-pressed={countBy === "words"}
              onClick={() => setCountBy("words")}
            >
              Words
            </button>
          </div>
        </div>

        <div className="spacer" />

        <div className="stepper">
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="Previous change"
            title="Previous change"
            disabled={currentIndex <= 0}
            onClick={() => onStep?.(currentIndex - 1)}
          >
            <ChevronLeftIcon size={14} />
          </button>
          <span className="stepper-label" aria-live="polite">
            Change {Math.min(currentIndex + 1, total)} of {total}
          </span>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="Next change"
            title="Next change"
            disabled={currentIndex >= total - 1}
            onClick={() => onStep?.(currentIndex + 1)}
          >
            <ChevronRightIcon size={14} />
          </button>
        </div>

        <button
          type="button"
          className="btn btn-sm"
          onClick={() =>
            setCollapsed(allCollapsed ? {} : Object.fromEntries(diff.hunks.map((_, i) => [i, true])))
          }
        >
          {allCollapsed ? "Expand all" : "Collapse all"}
        </button>
      </div>

      <div className="changes">{cards}</div>
    </div>
  );
}
