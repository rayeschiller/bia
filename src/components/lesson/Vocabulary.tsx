"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { VocabularyItem } from "@/lib/course";

const Vocabulary = createContext<((id: string) => VocabularyItem) | null>(null);

export function VocabularyProvider({ items, children }: { items: VocabularyItem[]; children: ReactNode }) {
  const lookup = useMemo(() => {
    const byId = new Map(items.map((item) => [item.id, item]));
    return (id: string) => {
      const item = byId.get(id);
      if (!item) throw new Error(`Unknown lesson item "${id}"`);
      return item;
    };
  }, [items]);
  return <Vocabulary.Provider value={lookup}>{children}</Vocabulary.Provider>;
}

export function useVocabulary() {
  const lookup = useContext(Vocabulary);
  if (!lookup) throw new Error("Missing lesson vocabulary");
  return lookup;
}
