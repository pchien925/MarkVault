"use client";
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
  const item = (active: boolean) =>
    cn(
      "flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
      active && "bg-accent font-medium text-accent-foreground hover:bg-accent",
    );

  return (
    <section className={cn("space-y-2 rounded-xl border bg-card p-3", className)}>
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

      <ul>
        <li>
          <button type="button" onClick={() => onSelect(null)} className={item(selected === null)}>
            <span className="flex-1 truncate">Tất cả tài liệu</span>
            <span className="text-xs tabular-nums text-muted-foreground">{docs.length}</span>
          </button>
        </li>
        {folders.map((f) => (
          <li key={f.id} style={{ paddingLeft: `${folderDepth(f) * 0.75}rem` }}>
            <button type="button" onClick={() => onSelect(f.id)} title={`${f.name} — ${accessTitle(f)}`} className={item(selected === f.id)}>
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
