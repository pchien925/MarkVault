import Link from "next/link";
import { Folder, Lock, LockOpen } from "lucide-react";
import type { FolderView } from "@/services/folders/types";

/** `basePath` is where folder links point: `<basePath>/<path>`. */
export function FolderGrid({
  folders,
  counts,
  basePath = "/f",
}: {
  folders: FolderView[];
  counts: Record<string, number>;
  basePath?: string;
}) {
  if (folders.length === 0) return null;
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {folders.map((f) => (
        <li key={f.id}>
          <Link
            href={`${basePath}/${f.path}`}
            className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-muted/60 active:bg-muted"
          >
            {f.locked ? (
              <Lock className="size-5 text-amber-600 dark:text-amber-400" />
            ) : f.isPrivate ? (
              <LockOpen className="size-5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Folder className="size-5 text-primary" />
            )}
            <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
            <span className="text-xs text-muted-foreground">
              {f.locked ? "Cần mật khẩu" : `${counts[f.id] ?? 0} tài liệu`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
