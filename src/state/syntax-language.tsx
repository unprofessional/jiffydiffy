import React, { createContext, useContext, useState } from "react";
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

export const SyntaxLanguageProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [language, setLanguageState] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved && isKnownLanguage(saved) ? saved : DEFAULT_LANGUAGE;
  });

  const setLanguage = (id: string) => {
    if (!isKnownLanguage(id)) return;
    setLanguageState(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  return (
    <SyntaxLanguageCtx.Provider value={{ language, setLanguage }}>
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
