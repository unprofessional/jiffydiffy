// Syntax picker options (src/features/syntax/languages.ts)
// Plain Text is the DEFAULT: prose is never guessed at unless the user
// opts into Auto-detect or picks a language (mads's call, 2026-12-12).
// Ids must match languages registered in features/syntax/highlight.ts
// ("auto" and "plaintext" are handled by the ruler, not hljs).

export const DEFAULT_LANGUAGE = "plaintext";

export const SYNTAX_LANGUAGES: { id: string; label: string }[] = [
  { id: "plaintext", label: "Plain Text" },
  { id: "auto", label: "Auto-detect" },
  { id: "javascript", label: "JavaScript" },
  { id: "typescript", label: "TypeScript" },
  { id: "json", label: "JSON" },
  { id: "html", label: "HTML/XML" },
  { id: "css", label: "CSS" },
  { id: "bash", label: "Bash" },
  { id: "markdown", label: "Markdown" },
  { id: "yaml", label: "YAML" },
  { id: "python", label: "Python" },
  { id: "java", label: "Java" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
  { id: "csharp", label: "C#" },
  { id: "go", label: "Go" },
  { id: "rust", label: "Rust" },
  { id: "sql", label: "SQL" },
  { id: "diff", label: "Diff" },
];

export function isKnownLanguage(id: string): boolean {
  return SYNTAX_LANGUAGES.some((l) => l.id === id);
}
