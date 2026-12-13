// src/features/diff/compare-options.ts
// The user-facing "Options" menu, and how it maps onto the engine's
// DiffOptions. Pure so it can be tested directly.
import type { DiffOptions } from "../../services/diff.service.ts";

export type CompareOptions = {
  ignoreCase: boolean;
  ignoreWhitespace: boolean;
  /** Unchanged lines shown around each change. */
  contextLines: number;
};

export const CONTEXT_LINE_CHOICES = [0, 1, 2, 3, 4, 5] as const;

export const DEFAULT_COMPARE_OPTIONS: CompareOptions = {
  ignoreCase: false,
  ignoreWhitespace: false,
  contextLines: 2,
};

const clampContext = (n: number) =>
  Math.min(CONTEXT_LINE_CHOICES[CONTEXT_LINE_CHOICES.length - 1],
    Math.max(CONTEXT_LINE_CHOICES[0], Math.round(n)));

/** The engine options a comparison runs with. */
export function toDiffOptions(o: CompareOptions): Partial<DiffOptions> {
  return {
    ignore_case: o.ignoreCase,
    ignore_whitespace: o.ignoreWhitespace,
    context_lines: clampContext(o.contextLines),
  };
}

/**
 * Read options back from storage (history entries). Anything missing or
 * malformed falls back to the defaults, so entries saved before options
 * existed restore as the defaults they actually ran with.
 */
export function normalizeOptions(raw: unknown): CompareOptions {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    ignoreCase: typeof o.ignoreCase === "boolean" ? o.ignoreCase : DEFAULT_COMPARE_OPTIONS.ignoreCase,
    ignoreWhitespace: typeof o.ignoreWhitespace === "boolean"
      ? o.ignoreWhitespace : DEFAULT_COMPARE_OPTIONS.ignoreWhitespace,
    contextLines: typeof o.contextLines === "number" && Number.isFinite(o.contextLines)
      ? clampContext(o.contextLines) : DEFAULT_COMPARE_OPTIONS.contextLines,
  };
}

/** True when any option differs from the defaults (to mark the Options button). */
export function isCustomized(o: CompareOptions): boolean {
  return o.ignoreCase !== DEFAULT_COMPARE_OPTIONS.ignoreCase
    || o.ignoreWhitespace !== DEFAULT_COMPARE_OPTIONS.ignoreWhitespace
    || o.contextLines !== DEFAULT_COMPARE_OPTIONS.contextLines;
}
