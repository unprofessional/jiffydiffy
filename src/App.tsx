// src/App.tsx
import { useEffect, useRef } from "react";
import "./App.css";
import { Editor } from "./components/Editor/Editor";
import { DiffView } from "./components/DiffView";
import { AppShell } from "./components/Layout/AppShell";
import { Controls } from "./components/Controls";
import { RecentDiffsProvider } from "./state/recent-diffs";

import { useScrollSync } from "./features/diff/use-scroll-sync";
import { useDiffApp } from "./features/diff/use-diff-app";
import { RUN_BLOCK_MESSAGE } from "./features/diff/run-gate";
import { hunkGhostRanges } from "./features/diff/ghost-bands";

/** How long "Show in editors" highlights the change's lines. */
const FLASH_MS = 1400;

function DiffApp() {
  const {
    left, right, setLeft, setRight,
    diff, compared, loading, error, currentHunk,
    linkScroll, setLinkScroll, options, setOptions,
    ghostA, setGhostA, ghostB, setGhostB,
    leftApi, rightApi,
    canRunDiff, runBlock, mapAtoB, mapBtoA,
    runDiff, resetAll, openFromHistory, centerOnHunk,
  } = useDiffApp();

  const { left: onLeftScroll, right: onRightScroll } = useScrollSync({
    linkScroll, mapAtoB, mapBtoA, leftApi, rightApi
  });

  // Cmd/Ctrl+Enter runs Compare from anywhere, including inside an editor.
  const runRef = useRef<() => void>(() => {});
  runRef.current = () => {
    if (canRunDiff && !loading) void runDiff();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        runRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Scroll both editors to a change and briefly highlight its lines.
  const flashTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  function showInEditors(index: number) {
    const h = diff?.hunks[index];
    if (!h) return;
    centerOnHunk(index);
    const { a, b } = hunkGhostRanges(h);
    setGhostA(a ? [a] : []);
    setGhostB(b ? [b] : []);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => {
      setGhostA([]);
      setGhostB([]);
    }, FLASH_MS);
  }

  let status: string | null = null;
  if (runBlock) status = RUN_BLOCK_MESSAGE[runBlock];
  else if (diff) status = "Compare again to update the results.";

  return (
    <AppShell onOpenDiff={openFromHistory}>
      <div className="workspace">
        <div className="editors">
          <Editor
            ref={leftApi as any}
            label="Before"
            placeholder="Paste or type the original text"
            value={left}
            onChange={setLeft}
            onScrollLines={(i) => onLeftScroll({ topLine: i.topLine })}
            ghostRanges={ghostA}
          />

          <Editor
            ref={rightApi as any}
            label="After"
            placeholder="Paste or type the changed text"
            value={right}
            onChange={setRight}
            onScrollLines={(i) => onRightScroll({ topLine: i.topLine })}
            ghostRanges={ghostB}
          />
        </div>

        <Controls
          loading={loading}
          canRun={canRunDiff}
          status={status}
          error={error}
          clearDisabled={!left && !right && !diff && !error}
          onClear={resetAll}
          onRun={() => { void runDiff(); }}
          linkScroll={linkScroll}
          onLinkScrollChange={setLinkScroll}
          options={options}
          onOptionsChange={setOptions}
        />

        <DiffView
          diff={diff}
          compared={compared}
          currentIndex={currentHunk}
          onStep={showInEditors}
          onShowInEditors={showInEditors}
          onHoverHunk={(h) => {
            if (!h || h.index == null) {
              setGhostA([]); setGhostB([]);
            } else {
              setGhostA(h.a ? [h.a] : []);
              setGhostB(h.b ? [h.b] : []);
            }
          }}
        />
      </div>
    </AppShell>
  );
}

export default function App() {
  return (
    <RecentDiffsProvider>
      <DiffApp />
    </RecentDiffsProvider>
  );
}
