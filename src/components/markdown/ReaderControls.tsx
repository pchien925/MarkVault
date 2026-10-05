"use client";
import { useEffect, useState } from "react";
import { ArrowUp, AArrowDown, AArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui.store";

/**
 * Scopes the reader-chosen text size to the markdown inside. The size itself
 * is `<html data-font>`, set before paint by `app/layout.tsx` (see `globals.css`).
 */
export function ReaderFont({ children }: { children: React.ReactNode }) {
  return <div className="reader-font">{children}</div>;
}

export function FontSizeButtons() {
  const step = useUiStore((s) => s.fontStep);
  const setStep = useUiStore((s) => s.setFontStep);
  return (
    <div className="inline-flex items-center rounded-md border">
      <Button variant="ghost" size="iconSm" className="pointer-coarse:size-11" onClick={() => setStep(step - 1)} aria-label="Chữ nhỏ hơn" title="Chữ nhỏ hơn">
        <AArrowDown />
      </Button>
      <Button variant="ghost" size="iconSm" className="pointer-coarse:size-11" onClick={() => setStep(step + 1)} aria-label="Chữ lớn hơn" title="Chữ lớn hơn">
        <AArrowUp />
      </Button>
    </div>
  );
}

/** Thin bar on the top edge showing how far the page has been scrolled. */
export function ReadingProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-header h-0.5">
      <div className="h-full origin-left bg-primary" style={{ transform: `scaleX(${progress})` }} />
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
