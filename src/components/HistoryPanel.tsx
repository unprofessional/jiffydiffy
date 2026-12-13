// src/components/HistoryPanel.tsx
// Slide-over list of recent comparisons, opened from the toolbar.
import { useEffect, useRef } from "react";
import { useRecentDiffs } from "../state/recent-diffs";
import { MAX_RECENTS } from "../state/recent-diffs-store";
import { changeCountLabel, historyTitle, historyWhen } from "../features/diff/labels";
import { CloseIcon } from "./Icons";

export function HistoryPanel({
  open,
  onClose,
  onOpenDiff,
}: {
  open: boolean;
  onClose: () => void;
  onOpenDiff?: (id: string) => void;
}) {
  const { items, clear } = useRecentDiffs();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // Remember what opened the panel (the toolbar's History button) so focus
    // can go back there when the panel closes, however it closes.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  const now = Date.now();

  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <aside id="history-panel" className="history" aria-label="History">
        <div className="history-head">
          <h2 className="history-title">History</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn icon-btn-quiet"
            aria-label="Close history"
            title="Close (Esc)"
            onClick={onClose}
          >
            <CloseIcon size={14} />
          </button>
        </div>

        <div className="history-list">
          {items.length === 0 ? (
            <p className="history-empty">
              Your last {MAX_RECENTS} comparisons will appear here.
            </p>
          ) : (
            <>
              <p className="history-caption">Last {MAX_RECENTS} comparisons</p>
              {items.map(({ meta }) => (
                <button
                  key={meta.id}
                  type="button"
                  className="history-item"
                  onClick={() => {
                    onOpenDiff?.(meta.id);
                    onClose();
                  }}
                >
                  <span className="history-item-title">{historyTitle(meta)}</span>
                  <span className="history-item-sub">
                    {changeCountLabel(meta.hunksCount)} · {historyWhen(meta.createdAt, now)}
                  </span>
                </button>
              ))}
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="history-foot">
            <button type="button" className="text-btn text-btn-danger" onClick={clear}>
              Clear history
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
