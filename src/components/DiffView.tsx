// src/components/DiffView.tsx
import { useMemo, useState, type JSX } from "react";
import type { DiffResult } from "../types/diff";
import { wordDiff } from "../utils/word-diff";
import { alignHunk } from "../features/diff/align-side-by-side";
import { Tokens } from "./Tokens";

type HoverPayload = {
  index: number | null;
  a: { from: number; to: number } | null;
  b: { from: number; to: number } | null;
};

export function DiffView({
  diff,
  currentIndex,
  onJumpTo,
  onHoverHunk,
}: {
  diff: DiffResult | null;
  currentIndex?: number;
  onJumpTo?: (index: number) => void;
  onHoverHunk?: (opts: HoverPayload) => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  // Collapse state is per hunk index, so it must not leak into a new result.
  const [collapsedFor, setCollapsedFor] = useState(diff);
  if (collapsedFor !== diff) {
    setCollapsedFor(diff);
    setCollapsed({});
  }

  // Alignment + word diffs depend only on the result. Memoize them so
  // re-renders (collapse toggles, hover, active hunk) don't rerun the DP.
  const aligned = useMemo(
    () => (diff?.hunks ?? []).map((h) =>
      alignHunk(h).rows.map((row) => ({
        ...row,
        words: row.left?.op === "delete" && row.right
          ? wordDiff(row.left.text, row.right.text)
          : null,
      })),
    ),
    [diff],
  );

  if (!diff) return <em className="diff-empty">Run a diff to see changes here.</em>;
  if (diff.hunks.length === 0) return <em className="diff-empty">No differences.</em>;

  const rendered = diff.hunks.map((h, hi) => {
    const rows: JSX.Element[] = aligned[hi].map(({ left, right, words }, ri) => {
      const key = `h${hi}-${ri}`;
      if (left?.op === "equal" && right) {
        return (
          <div key={key} className="row equal">
            <span className="gA">{left.ln}</span>
            <span className="cell cellA">{left.text || " "}</span>
            <span className="gB">{right.ln}</span>
            <span className="cell cellB">{right.text || " "}</span>
          </div>
        );
      }
      if (left && right && words) {
        // Replace row: show word-level diff
        const { aTokens, bTokens } = words;
        return (
          <div key={key} className="row replace">
            <span className="gA">{left.ln}</span>
            <span className="cell cellA delete"><Tokens tokens={aTokens} /></span>
            <span className="gB">{right.ln}</span>
            <span className="cell cellB insert"><Tokens tokens={bTokens} /></span>
          </div>
        );
      }
      if (left) {
        return (
          <div key={key} className="row delete">
            <span className="gA">{left.ln}</span>
            <span className="cell cellA delete">{left.text || " "}</span>
            <span className="gB"></span>
            <span className="cell cellB"></span>
          </div>
        );
      }
      return (
        <div key={key} className="row insert">
          <span className="gA"></span>
          <span className="cell cellA"></span>
          <span className="gB">{right!.ln}</span>
          <span className="cell cellB insert">{right!.text || " "}</span>
        </div>
      );
    });

    const isCollapsed = !!collapsed[hi];
    const isActive = currentIndex === hi;

    const aRange =
      h.a_lines > 0
        ? { from: h.a_start - 1, to: h.a_start - 1 + (h.a_lines - 1) }
        : null;
    const bRange =
      h.b_lines > 0
        ? { from: h.b_start - 1, to: h.b_start - 1 + (h.b_lines - 1) }
        : null;

    const emitHover = (enter: boolean) =>
      onHoverHunk?.({
        index: enter ? hi : null,
        a: enter ? aRange : null,
        b: enter ? bRange : null,
      });

    return (
      <div
        key={`hunk-${hi}`}
        className={`diff-wrap ${isActive ? "active" : ""}`}
        style={{ marginTop: 12 }}
        onMouseEnter={() => emitHover(true)}
        onMouseLeave={() => emitHover(false)}
        data-collapsed={isCollapsed ? "true" : "false"}
      >
        <div className="diff-header">
          <button
            type="button"
            className="collapse-btn"
            onClick={() => setCollapsed(m => ({ ...m, [hi]: !m[hi] }))}
            title={isCollapsed ? "Expand hunk" : "Collapse hunk"}
            aria-label={isCollapsed ? "Expand hunk" : "Collapse hunk"}
          >
            {isCollapsed ? "▸" : "▾"}
          </button>

          <div
            className="hunk-title"
            role="button"
            onClick={() => onJumpTo?.(hi)}
            title="Center editors on this change"
          >
            hunk {hi + 1} — A:{h.a_start},{h.a_lines} B:{h.b_start},{h.b_lines}
          </div>

          <button
            type="button"
            className="jump-btn"
            onClick={() => onJumpTo?.(hi)}
            title="Center editors on this change"
          >
            Jump
          </button>
        </div>

        {!isCollapsed && <div className="diff-body two-pane">{rows}</div>}
      </div>
    );
  });

  return <div className="diff-pane mono">{rendered}</div>;
}
