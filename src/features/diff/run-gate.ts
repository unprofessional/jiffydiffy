// src/features/diff/run-gate.ts
// Why "Run Diff" is (un)available — surfaced as the button's tooltip.

export type RunBlock = "empty" | "identical" | "unchanged" | null;

export function runBlockReason(left: string, right: string, locked: boolean): RunBlock {
  if (!left.trim() || !right.trim()) return "empty";
  if (left === right) return "identical";
  if (locked) return "unchanged";
  return null;
}

export const RUN_BLOCK_MESSAGE: Record<Exclude<RunBlock, null>, string> = {
  empty: "Paste text into both panes to compare",
  identical: "Both panes are identical — nothing to diff",
  unchanged: "No changes since last run",
};
