// src/features/diff/labels.ts
// Plain-language labels shown in the UI. Kept pure for testing.
import type { Hunk } from "../../types/diff";

/** "No differences" / "1 change" / "3 changes" */
export function changeCountLabel(n: number): string {
  if (n <= 0) return "No differences";
  return n === 1 ? "1 change" : `${n} changes`;
}

function span(start: number, count: number): string {
  return count === 1 ? `${start}` : `${start}–${start + count - 1}`;
}

/**
 * Where a change sits, in 1-based line numbers:
 *   "Lines 1–4 → 1–5", "Line 3 → 3", "Lines 4–5 added", "Line 7 removed"
 */
export function changeRangeLabel(h: Pick<Hunk, "a_start" | "a_lines" | "b_start" | "b_lines">): string {
  const { a_start, a_lines, b_start, b_lines } = h;
  if (a_lines === 0 && b_lines === 0) return "";
  if (a_lines === 0) return `${b_lines === 1 ? "Line" : "Lines"} ${span(b_start, b_lines)} added`;
  if (b_lines === 0) return `${a_lines === 1 ? "Line" : "Lines"} ${span(a_start, a_lines)} removed`;
  const plural = a_lines > 1 || b_lines > 1;
  return `${plural ? "Lines" : "Line"} ${span(a_start, a_lines)} → ${span(b_start, b_lines)}`;
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Today, 1:46 PM" / "Yesterday, 3:34 PM" / "Dec 9" / "Dec 9, 2025" (local time). */
export function historyWhen(ts: number, now: number = Date.now(), locale?: string): string {
  const d = new Date(ts);
  const today = new Date(now);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const time = d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  if (sameDay(d, today)) return `Today, ${time}`;
  if (sameDay(d, yesterday)) return `Yesterday, ${time}`;
  return d.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    ...(d.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** Title of a history entry: the first line of the Before text. */
export function historyTitle(meta: { aPreview?: string; bPreview?: string }): string {
  return meta.aPreview?.trim() || meta.bPreview?.trim() || "Untitled comparison";
}
