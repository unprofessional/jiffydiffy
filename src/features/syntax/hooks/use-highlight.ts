// src/features/syntax/hooks/use-highlight.ts
import { useMemo } from "react";
import { hljs } from "../highlight";
import { highlightLines } from "../highlight-lines";

export function useHighlight(value: string, lang: "auto" | string = "auto") {
  return useMemo(() => highlightLines(value, lang, hljs), [value, lang]);
}
