import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DocRecord } from "@/services/docs/types";

/** "Bài trước / Bài sau" within the doc's folder; see `services/docs/order.ts`. */
export function DocPager({ prev, next, basePath = "/d" }: { prev?: DocRecord; next?: DocRecord; basePath?: string }) {
  if (!prev && !next) return null;
  return (
    <nav aria-label="Bài trong cùng thư mục" className="mt-12 grid gap-3 border-t pt-6 sm:grid-cols-2 print:hidden">
      {prev ? <PagerLink doc={prev} dir="prev" basePath={basePath} /> : <span className="hidden sm:block" />}
      {next && <PagerLink doc={next} dir="next" basePath={basePath} />}
    </nav>
  );
}

function PagerLink({ doc, dir, basePath }: { doc: DocRecord; dir: "prev" | "next"; basePath: string }) {
  const isNext = dir === "next";
  return (
    <Link
      href={`${basePath}/${doc.slug}`}
      rel={dir}
      className={cn(
        "group flex flex-col gap-1 rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-muted/60 active:bg-muted",
        isNext && "sm:items-end sm:text-right",
      )}
    >
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        {!isNext && <ChevronLeft className="size-3.5" />}
        {isNext ? "Bài sau" : "Bài trước"}
        {isNext && <ChevronRight className="size-3.5" />}
      </span>
      <span className="font-medium leading-snug group-hover:text-primary">{doc.title}</span>
    </Link>
  );
}
