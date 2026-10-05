"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeChoice = "system" | "light" | "dark";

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
      setFontStep: (fontStep) => set({ fontStep: Math.max(-1, Math.min(2, fontStep)) }),
      adminNavCollapsed: false,
      setAdminNavCollapsed: (adminNavCollapsed) => set({ adminNavCollapsed }),
    }),
    { name: UI_STORAGE_KEY },
  ),
);

export function applyTheme(theme: ThemeChoice) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}
