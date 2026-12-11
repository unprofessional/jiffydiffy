// src/state/recent-diffs.tsx
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { makeDiffHash } from "../utils/diff-hash";
import {
  buildEntry,
  insertRecent,
  parseStored,
  STORAGE_KEY,
  type NewRecentDiff,
  type RecentDiffEntry,
} from "./recent-diffs-store";

export type { RecentDiffEntry, RecentDiffMeta } from "./recent-diffs-store";

type Ctx = {
  items: RecentDiffEntry[];
  add: (entry: NewRecentDiff) => Promise<void>;
  clear: () => void;
};

const RecentDiffsContext = createContext<Ctx | null>(null);

function loadInitial(): RecentDiffEntry[] {
  try {
    return parseStored(localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
}

export const RecentDiffsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  // Lazy initial load: avoids the first persist effect writing [] over the
  // stored history before a separate load effect has applied it.
  const [items, setItems] = useState<RecentDiffEntry[]>(loadInitial);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // storage full / unavailable — history stays in memory only
    }
  }, [items]);

  const add = useCallback<Ctx["add"]>(async (entry) => {
    let hash: string;
    try {
      hash = await makeDiffHash(entry.result);
    } catch {
      // No Web Crypto: fall back to the full serialized payload as the key.
      hash = JSON.stringify(entry.result?.hunks ?? []);
    }
    const next = buildEntry(entry, hash, newId(), Date.now());
    setItems((prev) => insertRecent(prev, next));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => ({ items, add, clear }), [items, add, clear]);

  return (
    <RecentDiffsContext.Provider value={value}>
      {children}
    </RecentDiffsContext.Provider>
  );
};

export function useRecentDiffs() {
  const ctx = useContext(RecentDiffsContext);
  if (!ctx) throw new Error("useRecentDiffs must be used within RecentDiffsProvider");
  return ctx;
}
