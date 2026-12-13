// src/components/Editor/TextAreaRuler.tsx
import { useMemo, type RefObject, type MutableRefObject } from "react";
import { useHighlight } from "../../features/syntax/hooks/use-highlight";
import { ghostBand } from "../../features/diff/ghost-bands";

type GhostRange = { from: number; to: number };
type RefLike<T extends HTMLElement> =
  RefObject<T | null> | MutableRefObject<T | null>;

export function TextAreaRuler({
  taRef,
  rulerRef,
  ghostRef,
  inputId,
  placeholder,
  value,
  onChange,
  logicalLines,
  ghostRanges,
  offsets,
  lineHeights,
  rowPx,
  padY,
  highlight = true,
  language = "auto",
}: {
  taRef: RefLike<HTMLTextAreaElement>;
  rulerRef: RefLike<HTMLDivElement>;
  ghostRef: RefLike<HTMLDivElement>;
  inputId?: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  logicalLines: string[];
  ghostRanges: GhostRange[];
  offsets: number[];
  lineHeights: number[];
  rowPx: number;
  padY: number;
  highlight?: boolean;
  /** "auto" or any registered language id, e.g. "typescript" */
  language?: "auto" | string;
}) {
  // Compute highlighted HTML (one pass across the entire buffer)
  const { linesHtml, language: detected } = useHighlight(value, language);

  // Full-width preview bands over the hovered hunk's line range
  // (DiffView emits inclusive line indices). Geometry fixes: content
  // padding offset + EOF-safe bottom edge.
  const bands = useMemo(
    () =>
      ghostRanges
        .map((r) =>
          ghostBand(r, {
            rowPx,
            padY,
            offsets,
            lineHeights,
            lineCount: logicalLines.length,
          }),
        )
        .filter((b): b is NonNullable<typeof b> => b != null),
    [ghostRanges, logicalLines.length, rowPx, padY, offsets, lineHeights],
  );

  return (
    <div className="ln-wrap">
      <div className="ln-ghosts" ref={ghostRef as any} aria-hidden="true">
        {bands.map((b, idx) => (
          <div
            key={idx}
            className="ln-ghost"
            style={{ top: b.top, height: b.height }}
          />
        ))}
      </div>

      <textarea
        ref={taRef as any}
        id={inputId}
        className="ln-textarea"
        placeholder={placeholder}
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
