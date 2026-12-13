// src/features/diff/run-gate.ts
// Why Compare is (un)available. Shown as the status line next to the button.

export type RunBlock = "empty" | "identical" | "unchanged" | null;

export function runBlockReason(left: string, right: string, locked: boolean): RunBlock {
  if (!left.trim() || !right.trim()) return "empty";
  if (left === right) return "identical";
  if (locked) return "unchanged";
  return null;
}

export const RUN_BLOCK_MESSAGE: Record<Exclude<RunBlock, null>, string> = {
  empty: "Add text to both sides to compare.",
  identical: "Both sides are the same.",
  unchanged: "Up to date. Edit either side or change an option to compare again.",
};
