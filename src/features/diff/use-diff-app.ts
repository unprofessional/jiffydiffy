// src/features/diff/use-diff-app.ts
import { useMemo, useRef, useState } from "react";
import type { DiffResult } from "../../types/diff";
import { invokeDiff } from "../../services/diff.service";
import type { EditorApi } from "../../components/Editor/Editor";
import { useRecentDiffs } from "../../state/recent-diffs";
import { buildLineMapAtoB, invertMap } from "./line-map";
import { useDiffRunLock } from "../../hooks/use-diff-run-lock";
import { runBlockReason } from "./run-gate";
import {
  DEFAULT_COMPARE_OPTIONS, normalizeOptions, toDiffOptions, type CompareOptions,
} from "./compare-options";

export type Compared = { aText?: string; options: CompareOptions };

const INITIAL_LEFT = '';
const INITIAL_RIGHT = '';

export function useDiffApp() {
  const [left, setLeft] = useState(INITIAL_LEFT);
  const [right, setRight] = useState(INITIAL_RIGHT);
  const [diff, setDiff] = useState<DiffResult | null>(null);
  // What the result on screen was made from: the Before text (for whole-text
  // stats) and the options (so word highlights match the way lines matched).
  // Kept apart from the editors and the Options menu, which may have changed
  // since.
  const [compared, setCompared] = useState<Compared | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [options, setOptions] = useState<CompareOptions>(DEFAULT_COMPARE_OPTIONS);

  const { add, items } = useRecentDiffs();
  // Options are part of both run snapshots: changing one re-enables Compare.
  const { isLocked, noteRun, clearLock } = useDiffRunLock({ left, right, options });

  const leftApi = useRef<EditorApi | null>(null);
  const rightApi = useRef<EditorApi | null>(null);

  const [linkScroll, setLinkScroll] = useState(false);
  const [currentHunk, setCurrentHunk] = useState(0);
  const [ghostA, setGhostA] = useState<{ from: number; to: number }[]>([]);
  const [ghostB, setGhostB] = useState<{ from: number; to: number }[]>([]);

  // Totals are in *editor* line coordinates (what the textarea shows), so a
  // trailing "\n" counts as a final empty line — that line is scrollable.
  const aTotal = useMemo(() => left.split("\n").length, [left]);
  const bTotal = useMemo(() => right.split("\n").length, [right]);

  const mapAtoB = useMemo(() => buildLineMapAtoB(diff, aTotal, bTotal), [diff, aTotal, bTotal]);
  const mapBtoA = useMemo(() => invertMap(diff, aTotal, bTotal), [diff, aTotal, bTotal]);

  /**
   * Run the diff on the current panes. Returns the fresh result (or null on
   * failure) so callers never have to read it back from stale render state.
   * This is the only place a run is recorded in history.
   */
  async function runDiff(): Promise<DiffResult | null> {
    const snapLeft = left;
    const snapRight = right;
    const snapOptions = options;
    setLoading(true);
    setError(null);
    try {
      const res = await invokeDiff(snapLeft, snapRight, toDiffOptions(snapOptions));
      setDiff(res);
      setCompared({ aText: snapLeft, options: snapOptions });
      setCurrentHunk(0);
      noteRun({ left: snapLeft, right: snapRight, options: snapOptions });
      void add({
        result: res,
        aText: snapLeft,
        bText: snapRight,
        options: snapOptions,
        meta: { aLabel: "Before", bLabel: "After" }, // match the editor labels
      });
      return res;
    } catch (e: any) {
      setError(String(e?.message ?? e));
      setDiff(null);
      setCompared(null);
      return null;
    } finally {
      setLoading(false);
    }
  }

  function resetAll() {
    setLeft(INITIAL_LEFT);
    setRight(INITIAL_RIGHT);
    setDiff(null);
    setCompared(null);
    setError(null);
    setCurrentHunk(0);
    setGhostA([]);
    setGhostB([]);
    clearLock();
  }

  function openFromHistory(id: string) {
    const hit = items.find((i) => i.meta.id === id);
    if (!hit) return;
    if (typeof hit.aText === "string") setLeft(hit.aText);
    if (typeof hit.bText === "string") setRight(hit.bText);
    // Entries saved before options existed ran with the defaults.
    const restored = normalizeOptions(hit.options);
    setOptions(restored);
    setDiff(hit.result);
    setCompared({ aText: hit.aText, options: restored });
    setError(null);
    setCurrentHunk(0);
    // The restored result already reflects the restored text and options.
    if (typeof hit.aText === "string" && typeof hit.bText === "string") {
      noteRun({ left: hit.aText, right: hit.bText, options: restored });
    }
  }

  function centerOnHunk(index: number) {
    if (!diff) return;
    const h = diff.hunks[index];
    if (!h) return;
    const aLine = Math.max(0, h.a_start - 1);
    const bLine = mapAtoB(aLine);
    leftApi.current?.scrollToLine(aLine, "center");
    rightApi.current?.scrollToLine(bLine, "center");
    setCurrentHunk(index);
  }

  const runBlock = runBlockReason(left, right, isLocked);
  const canRunDiff = runBlock === null;

  return {
    // state
    left, right, setLeft, setRight,
    diff, compared, loading, error, currentHunk, linkScroll, setLinkScroll,
    options, setOptions,
    ghostA, setGhostA, ghostB, setGhostB,
    // refs
    leftApi, rightApi,
    // computed
    canRunDiff, runBlock, mapAtoB, mapBtoA,
    // actions
    runDiff, resetAll, openFromHistory, centerOnHunk,
  };
}
