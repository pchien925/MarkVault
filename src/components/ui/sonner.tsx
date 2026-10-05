"use client";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useUiStore } from "@/stores/ui.store";

/** Global toast outlet; show toasts through `notify` in `lib/toast.ts`. */
export function Toaster(props: ToasterProps) {
  const theme = useUiStore((s) => s.theme);
  return (
    <Sonner
      // Sepia is a light theme; its colors come through the CSS variables below.
      theme={theme === "sepia" ? "light" : theme}
      position="bottom-right"
      closeButton
      className="font-sans"
      style={
        {
          "--normal-bg": "var(--card)",
          "--normal-text": "var(--card-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
}
