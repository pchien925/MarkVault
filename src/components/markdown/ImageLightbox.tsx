"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Shown = { src: string; alt: string };

/**
 * Click an image inside the markdown to see it full screen. Delegated from one
 * wrapper so `MarkdownView` stays a Server Component. Images inside a link
 * keep navigating instead.
 */
export function ImageLightbox({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);

  const onClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (!(target instanceof HTMLImageElement) || !target.closest(".markdown-body") || target.closest("a")) return;
    setShown({ src: target.currentSrc || target.src, alt: target.alt });
  };

  return (
    <div className="lightbox-scope" onClick={onClick}>
      {children}
      <Dialog open={!!shown} onOpenChange={(open) => !open && setShown(null)}>
        <DialogContent
          className="h-dvh max-h-dvh w-screen max-w-none place-content-center justify-items-center gap-3 overflow-hidden rounded-none border-0 bg-black/60 p-3 shadow-none sm:p-6"
          closeButtonClassName="text-white/80 hover:bg-white/15 hover:text-white"
          closeIconClassName="size-6"
          onClick={() => setShown(null)}
        >
          <DialogTitle className="sr-only">{shown?.alt || "Ảnh"}</DialogTitle>
          <DialogDescription className="sr-only">Bấm ra ngoài hoặc nhấn Esc để đóng.</DialogDescription>
          {shown && (
            // eslint-disable-next-line @next/next/no-img-element -- same arbitrary user image as in the markdown
            <img src={shown.src} alt={shown.alt} className="max-h-[85dvh] max-w-full rounded-md object-contain shadow-2xl" />
          )}
          {shown?.alt && <p className="max-w-prose text-center text-sm text-white/85">{shown.alt}</p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
