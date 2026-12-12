// Pure highlight pipeline (src/features/syntax/highlight-lines.ts)
// Extracted from useHighlight so the plaintext short-circuit is testable
// without React or a real hljs instance (review on PR #12, 2026-12-12).

export type HljsLike = {
  highlightAuto: (value: string) => { value: string; language?: string };
  highlight: (
    value: string,
    opts: { language: string; ignoreIllegals: boolean },
  ) => { value: string; language?: string };
};

export type HighlightOutcome = { language: string; linesHtml: string[] };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const toLines = (html: string) =>
  html.split("\n").map((l) => (l.length ? l : "&nbsp;"));

export function highlightLines(
  value: string,
  lang: string,
  hljs: HljsLike,
): HighlightOutcome {
  // Short-circuit empty
  if (!value) {
    return { language: lang === "auto" ? "plaintext" : lang, linesHtml: [""] };
  }

  // Plain Text must never touch hljs: "plaintext" is not a registered
  // language in our core build, so calling it throws + console.errors
  // on every edit in the default setting.
  if (lang === "plaintext") {
    return { language: "plaintext", linesHtml: toLines(esc(value)) };
  }

  let res: { value: string; language?: string } | null = null;
  try {
    res =
      lang === "auto"
        ? hljs.highlightAuto(value)
        : hljs.highlight(value, { language: lang, ignoreIllegals: true });
  } catch {
    // fall through to plain
  }

  const html = res?.value ?? esc(value);
  const language = res?.language ?? (lang === "auto" ? "plaintext" : lang);
  return { language, linesHtml: toLines(html) };
}
