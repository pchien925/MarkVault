"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import { AccessIcon, accessTitle, folderDepth } from "./folder-access";

/** Read-only folder list that filters the docs page; editing lives on /admin/folders. */
export function FolderFilter({
  folders,
  docs,
  selected,
  onSelect,
  className,
}: {
  folders: FolderView[];
  docs: DocRecord[];
  selected: string | null;
  onSelect: (folderId: string | null) => void;
  className?: string;
}) {
  const count = (id: string) => docs.filter((d) => d.folderId === id).length;
  const listRef = useRef<HTMLUListElement>(null);
  // Phones show a horizontal chip strip; keep the picked chip in view.
  // Only the strip scrolls (scrollIntoView would also drag the page along).
  useEffect(() => {
    const list = listRef.current;
    const chip = list?.querySelector<HTMLElement>('[aria-pressed="true"]')?.parentElement;
    if (!list || !chip || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2;
  }, [selected]);
  const item = (active: boolean) =>
    cn(
      "flex max-w-56 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-left text-sm hover:bg-muted",
      "lg:w-full lg:max-w-none lg:whitespace-normal lg:rounded-md lg:border-0 lg:px-2 lg:py-1.5",
      active && "border-transparent bg-accent font-medium text-accent-foreground hover:bg-accent",
    );

  return (
    <section className={cn("min-w-0 space-y-2 rounded-xl border bg-card p-3", className)}>
      <div className="flex items-center gap-2 pl-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Thư mục</h2>
        <Link
          href="/admin/folders"
          className="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Quản lý thư mục"
        >
          <Settings2 className="size-3.5" /> Quản lý
        </Link>
      </div>

      <ul ref={listRef} className="relative -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 lg:mx-0 lg:block lg:px-0 lg:pb-0">
        <li className="shrink-0">
          <button type="button" onClick={() => onSelect(null)} aria-pressed={selected === null} className={item(selected === null)}>
            <span className="flex-1 truncate">Tất cả tài liệu</span>
            <span className="text-xs tabular-nums text-muted-foreground">{docs.length}</span>
          </button>
        </li>
        {folders.map((f) => (
          <li
            key={f.id}
            className="shrink-0 lg:pl-[calc(var(--depth)*0.75rem)]"
            style={{ "--depth": folderDepth(f) } as React.CSSProperties}
          >
            <button
              type="button"
              onClick={() => onSelect(f.id)}
              aria-pressed={selected === f.id}
              title={`${f.name} — ${accessTitle(f)}`}
              className={item(selected === f.id)}
            >
              <span className="truncate">{f.name}</span>
              <AccessIcon folder={f} />
              <span className="ml-auto pl-1 text-xs tabular-nums text-muted-foreground">{count(f.id)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
