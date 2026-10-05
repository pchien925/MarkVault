"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeChoice = "system" | "light" | "sepia" | "dark";

/** localStorage key; `app/layout.tsx` reads it before paint to avoid a flash. */
export const UI_STORAGE_KEY = "mkv-ui";

interface UiState {
  theme: ThemeChoice;
  setTheme: (theme: ThemeChoice) => void;
  /** Reading font size step, 0 = default. */
  fontStep: number;
  setFontStep: (step: number) => void;
  /** Desktop admin sidebar shows icons only. */
  adminNavCollapsed: boolean;
  setAdminNavCollapsed: (collapsed: boolean) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: "system",
      setTheme: (theme) => set({ theme }),
      fontStep: 0,
      setFontStep: (step) => {
        const fontStep = Math.max(-1, Math.min(2, step));
        applyFontStep(fontStep);
        set({ fontStep });
      },
      adminNavCollapsed: false,
      setAdminNavCollapsed: (adminNavCollapsed) => set({ adminNavCollapsed }),
    }),
    { name: UI_STORAGE_KEY },
  ),
);

/** Mirrors the boot script in `app/layout.tsx`; `globals.css` sizes `.reader-font` from it. */
export function applyFontStep(step: number) {
  if (step === 0) delete document.documentElement.dataset.font;
  else document.documentElement.dataset.font = String(step);
}

export function applyTheme(theme: ThemeChoice) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  // An attribute, not a `.sepia` class: Tailwind's `sepia` filter utility would match that.
  if (theme === "sepia") document.documentElement.dataset.theme = "sepia";
  else delete document.documentElement.dataset.theme;
}
