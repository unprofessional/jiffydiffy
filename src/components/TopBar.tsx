// src/components/TopBar.tsx
import { useMemo, useState } from "react";
import type { DiffResult } from "../types/diff";
import { computeCoderStats, computeWriterStats } from "../features/diff/stats";
import { useFontScale, type FontSize } from "../state/font-scale";
import { useSyntaxLanguage } from "../state/syntax-language";
import { SYNTAX_LANGUAGES } from "../features/syntax/languages";

type ViewMode = "coder" | "writer";

export function TopBar({
  diff,
  initialMode = "coder",
  onModeChange,
}: {
  diff: DiffResult | null;
  /** optional seed if you start controlled later */
  initialMode?: ViewMode;
  /** optional hook for lifting state later */
  onModeChange?: (m: ViewMode) => void;
}) {
  const [mode, setMode] = useState<ViewMode>(initialMode);
  const { size, setSize } = useFontScale(); // ← global S/M/L font scale
  const { language, setLanguage } = useSyntaxLanguage();

  const stats = useMemo(
    () =>
      mode === "coder" ? computeCoderStats(diff) : computeWriterStats(diff),
    [mode, diff],
  );

  const { added, removed, unchanged, similarityPct } = stats;

  const labelAdd = mode === "coder" ? "Lines added" : "Words added";
  const labelDel = mode === "coder" ? "Lines removed" : "Words removed";
  const labelEq = mode === "coder" ? "Lines unchanged" : "Words unchanged";

  const switchTo = (m: ViewMode) => {
    setMode(m);
    onModeChange?.(m);
  };

  const setFont = (s: FontSize) => setSize(s);

  return (
    <div className="topbar">
      <div className="brand">
        <span className="brand-mark">JiffyDiffy</span>
      </div>

      <div
        className="view-switch"
        role="tablist"
        aria-label="Statistics view mode"
      >
        <button
          role="tab"
          aria-selected={mode === "coder"}
          className={`seg ${mode === "coder" ? "active" : ""}`}
          onClick={() => switchTo("coder")}
          title="Developer-oriented stats (lines)"
        >
          Coder
        </button>
        <button
          role="tab"
          aria-selected={mode === "writer"}
          className={`seg ${mode === "writer" ? "active" : ""}`}
          onClick={() => switchTo("writer")}
          title="Writer-oriented stats (words)"
        >
          Writer
        </button>
      </div>

      <div className="lang-switch">
        <select
          aria-label="Syntax highlighting language"
          title="Syntax highlighting (Plain Text by default)"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
        >
          {SYNTAX_LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </div>

      <div className="stats" aria-live="polite">
        <span className="badge badge-add" title={labelAdd}>
          +{added}
        </span>
        <span className="badge badge-del" title={labelDel}>
          -{removed}
        </span>
        <span className="badge badge-eq" title={labelEq}>
          {unchanged}
        </span>
        <span className="divider" aria-hidden>
          •
        </span>
        <span className="badge badge-pct" title="Similarity">
          {similarityPct}%
        </span>
      </div>

      {/* S / M / L font size */}
      <div className="font-switch" role="group" aria-label="Font size">
        <button
          className={`seg ${size === "S" ? "active" : ""}`}
          onClick={() => setFont("S")}
          title="Small (Ctrl/Cmd + - to decrease)"
          aria-pressed={size === "S"}
        >
          S
        </button>
        <button
          className={`seg ${size === "M" ? "active" : ""}`}
          onClick={() => setFont("M")}
          title="Medium (Ctrl/Cmd + 0 to reset)"
          aria-pressed={size === "M"}
        >
          M
        </button>
        <button
          className={`seg ${size === "L" ? "active" : ""}`}
          onClick={() => setFont("L")}
          title="Large (Ctrl/Cmd + = to increase)"
          aria-pressed={size === "L"}
        >
          L
        </button>
      </div>
    </div>
  );
}
