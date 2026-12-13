// src/components/Controls.tsx
// The action row under the editors: Compare, Clear, a plain-language status,
// Scroll together, and the Options menu.
import { useEffect, useId, useRef, useState } from "react";
import {
  CONTEXT_LINE_CHOICES, isCustomized, type CompareOptions,
} from "../features/diff/compare-options";
import { ChevronDownIcon } from "./Icons";
import { MOD } from "../utils/platform";

type Props = {
  loading: boolean;
  canRun: boolean;
  /** Plain-language status next to the buttons (why Compare is unavailable, etc). */
  status: string | null;
  error: string | null;
  clearDisabled: boolean;
  onClear: () => void;
  onRun: () => void;
  linkScroll: boolean;
  onLinkScrollChange: (v: boolean) => void;
  options: CompareOptions;
  onOptionsChange: (o: CompareOptions) => void;
};

export function Controls({
  loading, canRun, status, error, clearDisabled, onClear, onRun,
  linkScroll, onLinkScrollChange, options, onOptionsChange,
}: Props) {
  return (
    <div className="actions">
      <button
        type="button"
        className="btn btn-primary"
        onClick={onRun}
        disabled={loading || !canRun}
        aria-keyshortcuts={MOD === "⌘" ? "Meta+Enter" : "Control+Enter"}
      >
        {loading ? "Comparing…" : "Compare"}
        <kbd className="kbd">{MOD}↵</kbd>
      </button>
      <button type="button" className="btn" onClick={onClear} disabled={loading || clearDisabled}>
        Clear
      </button>

      {error ? (
        <span className="status status-error" role="alert">
          Couldn't compare: {error}
        </span>
      ) : (
        <span className="status" aria-live="polite">
          {status}
        </span>
      )}

      <div className="actions-spacer" />

      <label className="check" title="Scroll both sides together, keeping matching lines side by side">
        <input
          type="checkbox"
          checked={linkScroll}
          onChange={(e) => onLinkScrollChange(e.target.checked)}
        />
        Scroll together
      </label>

      <OptionsMenu options={options} onChange={onOptionsChange} />
    </div>
  );
}

function OptionsMenu({
  options,
  onChange,
}: {
  options: CompareOptions;
  onChange: (o: CompareOptions) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const customized = isCustomized(options);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const set = (patch: Partial<CompareOptions>) => onChange({ ...options, ...patch });

  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="btn"
        aria-expanded={open}
        aria-controls={panelId}
        data-active={open || undefined}
        onClick={() => setOpen((o) => !o)}
      >
        Options
        {customized && <span className="dot" aria-label="(changed)" />}
        <ChevronDownIcon size={12} className={open ? "flip" : undefined} />
      </button>

      {open && (
        <div id={panelId} className="menu" role="group" aria-label="Comparison options">
          <label className="check">
            <input
              type="checkbox"
              checked={options.ignoreCase}
              onChange={(e) => set({ ignoreCase: e.target.checked })}
            />
            Ignore upper/lower case
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={options.ignoreWhitespace}
              onChange={(e) => set({ ignoreWhitespace: e.target.checked })}
            />
            Ignore spaces and tabs
          </label>
          <label className="menu-row">
            Lines of context around changes
            <select
              className="select select-sm"
              value={options.contextLines}
              onChange={(e) => set({ contextLines: Number(e.target.value) })}
            >
              {CONTEXT_LINE_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}
