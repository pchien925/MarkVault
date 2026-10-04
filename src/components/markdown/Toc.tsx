"use client";
import { useEffect, useState } from "react";
import { ListTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import type { Heading } from "./headings";

function useActiveHeading(ids: string[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (ids.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-64px 0px -70% 0px" },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [ids]);
  return active;
}

function TocList({ headings, active, wrap }: { headings: Heading[]; active: string | null; wrap?: (link: React.ReactNode) => React.ReactNode }) {
  const minDepth = Math.min(...headings.map((h) => h.depth));
  return (
    <ul className="space-y-1 text-sm">
      {headings.map((h) => {
        const link = (
          <a
            href={`#${h.id}`}
            className={cn(
              "block rounded px-2 py-1 leading-snug text-muted-foreground transition-colors hover:text-foreground",
              active === h.id && "bg-accent font-medium text-accent-foreground",
            )}
            style={{ paddingLeft: `${0.5 + (h.depth - minDepth) * 0.75}rem` }}
          >
            {h.text}
          </a>
        );
        return <li key={h.id}>{wrap ? wrap(link) : link}</li>;
      })}
    </ul>
  );
}

/** Sticky sidebar on wide screens. */
export function TocSidebar({ headings }: { headings: Heading[] }) {
  const active = useActiveHeading(headings.map((h) => h.id));
  if (headings.length < 2) return null;
  return (
    <nav aria-label="Mục lục" className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto">
      <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Mục lục</p>
      <TocList headings={headings} active={active} />
    </nav>
  );
}

/** Floating button + popover on phones and tablets. */
export function TocButton({ headings }: { headings: Heading[] }) {
  const active = useActiveHeading(headings.map((h) => h.id));
  if (headings.length < 2) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="rounded-full bg-card shadow-lg" aria-label="Mục lục">
          <ListTree />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="max-h-[60dvh] w-72 overflow-y-auto p-2">
        <TocList headings={headings} active={active} wrap={(link) => <PopoverClose asChild>{link}</PopoverClose>} />
      </PopoverContent>
    </Popover>
  );
}
