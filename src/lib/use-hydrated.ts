"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False during SSR and hydration, true after. For UI driven by localStorage
 * (persisted zustand state), which the server cannot know — rendering it
 * before hydration would mismatch the server HTML.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
