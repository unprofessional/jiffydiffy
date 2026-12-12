// src/components/Editor/TextAreaRuler.tsx
import { useMemo, type RefObject, type MutableRefObject } from "react";
import { useHighlight } from "../../features/syntax/hooks/use-highlight";
import { ghostSegments } from "../../features/diff/ghost-segments";

type GhostRange = { from: number; to: number };
type RefLike<T extends HTMLElement> =
  RefObject<T | null> | MutableRefObject<T | null>;

export function TextAreaRuler({
  taRef,
  rulerRef,
  ghostRef,
  value,
  onChange,
  logicalLines,
  ghostRanges,
  offsets,
  gutterHeights,
  rowPx,
  charPx,
  padX,
  padY,
  // NEW:
  highlight = true,
  language = "auto",
}: {
  taRef: RefLike<HTMLTextAreaElement>;
  rulerRef: RefLike<HTMLDivElement>;
  ghostRef: RefLike<HTMLDivElement>;
  value: string;
  onChange: (v: string) => void;
  logicalLines: string[];
  ghostRanges: GhostRange[];
  offsets: number[];
  gutterHeights: number[];
  rowPx: number;
  charPx: number;
  padX: number;
  padY: number;
  highlight?: boolean;
  /** "auto" or any registered language id, e.g. "typescript" */
  language?: "auto" | string;
}) {
  // Compute highlighted HTML (one pass across the entire buffer)
  const { linesHtml, language: detected } = useHighlight(value, language);

  // Word-snug pixel rectangles for the hunk-hover preview
  const segments = useMemo(
    () =>
      ghostRanges.flatMap((r) =>
        ghostSegments(logicalLines, r, {
          charPx,
          rowPx,
          padX,
          padY,
          offsets,
          gutterHeights,
        }),
      ),
    [
      ghostRanges,
      logicalLines,
      charPx,
      rowPx,
      padX,
      padY,
      offsets,
      gutterHeights,
    ],
  );

  return (
    <div className="ln-wrap">
      <div className="ln-ghosts" ref={ghostRef as any} aria-hidden="true">
        {segments.map((s, idx) => (
          <div
            key={idx}
            className="ln-ghost"
            style={
              s.width == null
                ? { top: s.top, height: s.height, left: s.left, right: s.left }
                : { top: s.top, height: s.height, left: s.left, width: s.width }
            }
          />
        ))}
      </div>

      <textarea
        ref={taRef as any}
        className="ln-textarea"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        wrap="soft"
      />

      <div
        className="ln-ruler"
        ref={rulerRef as any}
        aria-hidden="true"
        data-lang={detected}
      >
        {logicalLines.map((line, i) => (
          <div
            key={i}
            className="rline hljs" // hljs theme selectors
            // If highlighting, inject precomputed HTML; otherwise show plain text
            {...(highlight
              ? {
                  dangerouslySetInnerHTML: { __html: linesHtml[i] ?? "&nbsp;" },
                }
              : { children: line.length ? line : "\u00A0" })}
          />
        ))}
      </div>
    </div>
  );
}
