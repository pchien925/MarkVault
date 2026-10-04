"use client";
import { useEffect } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import { applyTheme, useUiStore, type ThemeChoice } from "@/stores/ui.store";

const NEXT: Record<ThemeChoice, ThemeChoice> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<ThemeChoice, string> = { system: "Theo hệ thống", light: "Sáng", dark: "Tối" };

export function ThemeToggle() {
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

  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(NEXT[theme])}
      aria-label={`Giao diện: ${LABEL[theme]}`}
      title={`Giao diện: ${LABEL[theme]}`}
    >
      <Icon />
    </Button>
  );
}
