"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight, Folder, FolderOpen, Home, Lock, LockOpen, Tag } from "lucide-react";
import { cn } from "@/lib/cn";
import type { FolderView } from "@/services/folders/types";

export interface SidebarData {
  folders: FolderView[];
  tags: string[];
  /** Readable docs per folder id (`root` for the top level). */
  counts: Record<string, number>;
}

function FolderIcon({ folder, open }: { folder: FolderView; open: boolean }) {
  if (folder.locked) return <Lock className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />;
  if (folder.isPrivate) return <LockOpen className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />;
  const Icon = open ? FolderOpen : Folder;
  return <Icon className="size-4 shrink-0 text-muted-foreground" />;
}

function FolderNode({
  folder,
  childrenOf,
  counts,
  currentPath,
  onNavigate,
}: {
  folder: FolderView;
  childrenOf: Map<string | null, FolderView[]>;
  counts: Record<string, number>;
  currentPath: string | null;
  onNavigate?: () => void;
}) {
  const kids = childrenOf.get(folder.id) ?? [];
  const isCurrent = currentPath === folder.path;
  const inside = !!currentPath && currentPath.startsWith(`${folder.path}/`);
  const [open, setOpen] = useState(isCurrent || inside);
  const expanded = open || inside;

  return (
    <li>
      <div
        className={cn(
          "group flex items-center rounded-md text-sm hover:bg-muted",
          isCurrent && "bg-accent text-accent-foreground hover:bg-accent",
        )}
      >
        <button
          type="button"
          onClick={() => setOpen(!expanded)}
          className={cn("grid size-7 shrink-0 pointer-coarse:size-11 cursor-pointer place-items-center rounded text-muted-foreground", kids.length === 0 && "invisible")}
          aria-label={expanded ? "Thu gọn" : "Mở rộng"}
          aria-expanded={expanded}
        >
          <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
        </button>
        <Link href={`/f/${folder.path}`} onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-2">
          <FolderIcon folder={folder} open={expanded} />
          <span className="truncate">{folder.name}</span>
          {!folder.locked && counts[folder.id] ? (
            <span className="ml-auto text-xs text-muted-foreground">{counts[folder.id]}</span>
          ) : null}
        </Link>
      </div>
      {expanded && kids.length > 0 && (
        <ul className="ml-3.5 border-l pl-1">
          {kids.map((k) => (
            <FolderNode key={k.id} folder={k} childrenOf={childrenOf} counts={counts} currentPath={currentPath} onNavigate={onNavigate} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function SidebarNav({ data, onNavigate }: { data: SidebarData; onNavigate?: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentPath = pathname.startsWith("/f/") ? decodeURIComponent(pathname.slice(3)) : null;
  const currentTag = pathname === "/" ? searchParams.get("tag") : null;

  const childrenOf = new Map<string | null, FolderView[]>();
  for (const f of data.folders) {
    const list = childrenOf.get(f.parentId) ?? [];
    list.push(f);
    childrenOf.set(f.parentId, list);
  }
  for (const list of childrenOf.values()) list.sort((a, b) => a.name.localeCompare(b.name, "vi"));

  return (
    <nav className="space-y-6 p-3 text-sm" aria-label="Thư mục">
      <div>
        <Link
          href="/"
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted",
            pathname === "/" && !currentTag && "bg-accent text-accent-foreground hover:bg-accent",
          )}
        >
          <Home className="size-4 text-muted-foreground" />
          Tất cả tài liệu
        </Link>
      </div>

      <div>
        <p className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Thư mục</p>
        {data.folders.length === 0 ? (
          <p className="px-2 text-muted-foreground">Chưa có thư mục.</p>
        ) : (
          <ul>
            {(childrenOf.get(null) ?? []).map((f) => (
              <FolderNode key={f.id} folder={f} childrenOf={childrenOf} counts={data.counts} currentPath={currentPath} onNavigate={onNavigate} />
            ))}
          </ul>
        )}
      </div>

      {data.tags.length > 0 && (
        <div>
          <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tag</p>
          <div className="flex flex-wrap gap-1.5 px-2">
            {data.tags.map((tag) => (
              <Link
                key={tag}
                href={currentTag === tag ? "/" : `/?tag=${encodeURIComponent(tag)}`}
                onClick={onNavigate}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted",
                  currentTag === tag && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                )}
              >
                <Tag className="size-3" />
                {tag}
              </Link>
            ))}
          </div>
        </div>
      )}
    </nav>
  );
}
