import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_LANGUAGE,
  isKnownLanguage,
} from "../features/syntax/languages";

const STORAGE_KEY = "ui.syntaxLanguage";

type Ctx = {
  language: string;
  setLanguage: (id: string) => void;
};

const SyntaxLanguageCtx = createContext<Ctx | null>(null);

// storage can throw when unavailable (private mode, quota); match the
// recent-diffs guard instead of crashing the provider
const readSaved = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

const writeSaved = (id: string) => {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // preference just won't persist
  }
};

export const SyntaxLanguageProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [language, setLanguageState] = useState<string>(() => {
    const saved = readSaved();
    return saved && isKnownLanguage(saved) ? saved : DEFAULT_LANGUAGE;
  });

  const setLanguage = useCallback((id: string) => {
    if (!isKnownLanguage(id)) return;
    setLanguageState(id);
    writeSaved(id);
  }, []);

  const value = useMemo(
    () => ({ language, setLanguage }),
    [language, setLanguage],
  );

  return (
    <SyntaxLanguageCtx.Provider value={value}>
      {children}
    </SyntaxLanguageCtx.Provider>
  );
};

export function useSyntaxLanguage(): Ctx {
  const ctx = useContext(SyntaxLanguageCtx);
  if (!ctx) {
    throw new Error(
      "useSyntaxLanguage must be used within SyntaxLanguageProvider",
    );
  }
  return ctx;
}
