"use client";
import { useEffect, useState } from "react";
import { ArrowUp, AArrowDown, AArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui.store";

/** Applies the reader-chosen text size to the markdown inside (see `globals.css`). */
export function ReaderFont({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const step = useUiStore((s) => s.fontStep);
  return <div data-font={hydrated ? step : 0}>{children}</div>;
}

export function FontSizeButtons() {
  const step = useUiStore((s) => s.fontStep);
  const setStep = useUiStore((s) => s.setFontStep);
  return (
    <div className="inline-flex items-center rounded-md border">
      <Button variant="ghost" size="iconSm" onClick={() => setStep(step - 1)} aria-label="Chữ nhỏ hơn" title="Chữ nhỏ hơn">
        <AArrowDown />
      </Button>
      <Button variant="ghost" size="iconSm" onClick={() => setStep(step + 1)} aria-label="Chữ lớn hơn" title="Chữ lớn hơn">
        <AArrowUp />
      </Button>
    </div>
  );
}

export function BackToTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <Button
      variant="outline"
      size="icon"
      className={cn("rounded-full bg-card shadow-lg transition-opacity", !visible && "pointer-events-none opacity-0")}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Lên đầu trang"
      tabIndex={visible ? 0 : -1}
    >
      <ArrowUp />
    </Button>
  );
}
