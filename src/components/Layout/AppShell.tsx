// src/components/Layout/AppShell.tsx
import React, { useCallback, useState } from "react";
import { Toolbar } from "../Toolbar";
import { HistoryPanel } from "../HistoryPanel";
import { FontScaleProvider, useFontScale } from "../../state/font-scale";
import { SyntaxLanguageProvider } from "../../state/syntax-language";
import "../../styles/app-shell.css";
import "../../styles/syntax.css";

export const AppShell: React.FC<{
  onOpenDiff?: (id: string) => void;
  children: React.ReactNode;
}> = ({ onOpenDiff, children }) => {
  return (
    <FontScaleProvider>
      <SyntaxLanguageProvider>
        <AppShellInner onOpenDiff={onOpenDiff}>{children}</AppShellInner>
      </SyntaxLanguageProvider>
    </FontScaleProvider>
  );
};

const AppShellInner: React.FC<{
  onOpenDiff?: (id: string) => void;
  children: React.ReactNode;
}> = ({ onOpenDiff, children }) => {
  const { vars } = useFontScale(); // exposes --ui-font, --code-font, --code-line-height
  const [historyOpen, setHistoryOpen] = useState(false);
  const closeHistory = useCallback(() => setHistoryOpen(false), []);

  return (
    <div className="app-shell" style={vars}>
      <Toolbar historyOpen={historyOpen} onToggleHistory={() => setHistoryOpen((o) => !o)} />
      <main className="app-main">{children}</main>
      <HistoryPanel open={historyOpen} onClose={closeHistory} onOpenDiff={onOpenDiff} />
    </div>
  );
};
