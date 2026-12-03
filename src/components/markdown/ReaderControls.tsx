"use client";
import { useEffect, useState } from "react";
import { ArrowUp, AArrowDown, AArrowUp, FileDown } from "lucide-react";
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

/**
 * Readies the page for printing and returns the undo: the tab title becomes the
 * doc title (browsers suggest it as the PDF file name), the theme turns light
 * whatever the reader chose, and collapsed `<details>` open. Print layout
 * itself is `@media print` in `globals.css`.
 */
export function preparePrint(title: string): () => void {
  const root = document.documentElement;
  const prev = { title: document.title, dark: root.classList.contains("dark"), theme: root.dataset.theme };
  const closed = Array.from(document.querySelectorAll<HTMLDetailsElement>(".markdown-body details:not([open])"));

  document.title = title;
  root.classList.remove("dark");
  delete root.dataset.theme;
  closed.forEach((d) => (d.open = true));

  return () => {
    document.title = prev.title;
    root.classList.toggle("dark", prev.dark);
    if (prev.theme) root.dataset.theme = prev.theme;
    closed.forEach((d) => (d.open = false));
  };
}

/** Lazy images below the fold would print blank: load them all first, waiting at most `timeoutMs`. */
async function loadAllImages(timeoutMs = 3000) {
  const images = Array.from(document.querySelectorAll<HTMLImageElement>(".markdown-body img"));
  images.forEach((img) => (img.loading = "eager"));
  const loaded = Promise.all(images.map((img) => img.decode().catch(() => undefined)));
  await Promise.race([loaded, new Promise((r) => setTimeout(r, timeoutMs))]);
}

/** "Xuất PDF": the browser's print dialog, where "Save as PDF" makes the file. Also readies Ctrl+P on this page. */
export function PrintButton({ title }: { title: string }) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let undo: (() => void) | null = null;
    const before = () => {
      undo ??= preparePrint(title);
    };
    const after = () => {
      undo?.();
      undo = null;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      after();
    };
  }, [title]);

  const onClick = async () => {
    setBusy(true);
    try {
      await loadAllImages();
    } finally {
      setBusy(false);
    }
    window.print();
  };

  return (
    <Button
      variant="outline"
      size="sm"
      className="pointer-coarse:h-11"
      onClick={onClick}
      disabled={busy}
      aria-label="Xuất PDF"
      title="Xuất PDF (chọn “Lưu dưới dạng PDF” trong hộp thoại in)"
    >
      <FileDown /> <span className="hidden sm:inline">PDF</span>
    </Button>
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
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-header h-0.5 print:hidden">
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
