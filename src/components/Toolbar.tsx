// src/components/Toolbar.tsx
// The single app toolbar: History, app name, highlighting, text size.
import { useFontScale } from "../state/font-scale";
import { useSyntaxLanguage } from "../state/syntax-language";
import { SYNTAX_LANGUAGES } from "../features/syntax/languages";
import { HistoryIcon } from "./Icons";
import { MOD } from "../utils/platform";

export function Toolbar({
  historyOpen,
  onToggleHistory,
}: {
  historyOpen: boolean;
  onToggleHistory: () => void;
}) {
  const { size, grow, shrink } = useFontScale();
  const { language, setLanguage } = useSyntaxLanguage();

  return (
    <header className="toolbar">
      <button
        type="button"
        className="icon-btn"
        aria-label="History"
        title="History"
        aria-expanded={historyOpen}
        aria-controls="history-panel"
        data-active={historyOpen || undefined}
        onClick={onToggleHistory}
      >
        <HistoryIcon />
      </button>
      <span className="app-name">JiffyDiffy</span>

      <div className="toolbar-spacer" />

      <label className="field">
        <span className="field-label">Highlighting</span>
        <select
          className="select"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          title="Colour the text as code. Plain text turns highlighting off."
        >
          {SYNTAX_LANGUAGES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>

      <div className="segmented" role="group" aria-label="Text size">
        <button
          type="button"
          className="seg seg-a-small"
          onClick={shrink}
          disabled={size === "S"}
          aria-label="Smaller text"
          title={`Smaller text (${MOD}−)`}
        >
          A
        </button>
        <button
          type="button"
          className="seg seg-a-large"
          onClick={grow}
          disabled={size === "L"}
          aria-label="Larger text"
          title={`Larger text (${MOD}+)`}
        >
          A
        </button>
      </div>
    </header>
  );
}
