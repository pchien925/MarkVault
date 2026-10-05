"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

const RECENT_LIMIT = 10;

/**
 * The reader's own shelf, kept on this device only. Slugs, not titles: the
 * home page resolves them against what the visitor may read right now, so a
 * renamed, deleted or re-locked doc simply drops out.
 */
interface ReaderState {
  /** Newest first. */
  recent: string[];
  visit: (slug: string) => void;
  favorites: string[];
  toggleFavorite: (slug: string) => void;
  removeRecent: (slug: string) => void;
}

export const useReaderStore = create<ReaderState>()(
  persist(
    (set) => ({
      recent: [],
      visit: (slug) => set((s) => ({ recent: [slug, ...s.recent.filter((r) => r !== slug)].slice(0, RECENT_LIMIT) })),
      removeRecent: (slug) => set((s) => ({ recent: s.recent.filter((r) => r !== slug) })),
      favorites: [],
      toggleFavorite: (slug) =>
        set((s) => ({
          favorites: s.favorites.includes(slug) ? s.favorites.filter((f) => f !== slug) : [slug, ...s.favorites],
        })),
    }),
    { name: "mkv-reader" },
  ),
);
