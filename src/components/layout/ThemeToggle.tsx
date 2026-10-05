"use client";
import { useEffect } from "react";
import { Coffee, Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import { applyTheme, useUiStore, type ThemeChoice } from "@/stores/ui.store";

const NEXT: Record<ThemeChoice, ThemeChoice> = { system: "light", light: "sepia", sepia: "dark", dark: "system" };
const LABEL: Record<ThemeChoice, string> = { system: "Theo hệ thống", light: "Sáng", sepia: "Sepia", dark: "Tối" };
const ICON: Record<ThemeChoice, typeof Sun> = { system: Monitor, light: Sun, sepia: Coffee, dark: Moon };

/**
 * Icon button by default. Passing `showLabel` renders a plain row-style button
 * (styled by `className`) instead, with the label shown when it is true.
 */
export function ThemeToggle({ showLabel, className }: { showLabel?: boolean; className?: string } = {}) {
  const hydrated = useHydrated();
  const stored = useUiStore((s) => s.theme);
  const theme = hydrated ? stored : "system";
  const setTheme = useUiStore((s) => s.setTheme);

  useEffect(() => {
    // Before hydration the boot script in `app/layout.tsx` has already applied it.
    if (!hydrated) return;
    applyTheme(theme);
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [hydrated, theme]);

  const Icon = ICON[theme];
  const label = `Giao diện: ${LABEL[theme]}`;
  if (showLabel !== undefined) {
    return (
      <button type="button" onClick={() => setTheme(NEXT[theme])} aria-label={label} title={label} className={className}>
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        {showLabel && <span className="truncate">{label}</span>}
      </button>
    );
  }
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(NEXT[theme])}
      aria-label={label}
      title={label}
    >
      <Icon />
    </Button>
  );
}
