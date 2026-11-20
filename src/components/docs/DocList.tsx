import Link from "next/link";
import { FileText, Folder } from "lucide-react";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";

const dateFormat = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function DocList({
  docs,
  folders,
  showFolder = false,
  empty = "Chưa có tài liệu nào.",
  basePath = "/d",
}: {
  docs: DocRecord[];
  folders?: FolderView[];
  showFolder?: boolean;
  empty?: string;
  /** Where doc links point: `<basePath>/<slug>`. */
  basePath?: string;
}) {
  if (docs.length === 0) {
    return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{empty}</p>;
  }
  const folderName = new Map(folders?.map((f) => [f.id, f.name]));

  return (
    <ul className="divide-y overflow-hidden rounded-lg border bg-card">
      {docs.map((doc) => (
        <li key={doc.id}>
          <Link
            href={`${basePath}/${doc.slug}`}
            className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/60 active:bg-muted"
          >
            <FileText className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium leading-snug">{doc.title}</span>
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {showFolder && doc.folderId && folderName.get(doc.folderId) && (
                  <span className="inline-flex items-center gap-1">
                    <Folder className="size-3" />
                    {folderName.get(doc.folderId)}
                  </span>
                )}
                <span>{formatDate(doc.updatedAt)}</span>
                <span>{formatSize(doc.size)}</span>
                {doc.tags.map((t) => (
                  <span key={t} className="rounded-full bg-muted px-2 py-0.5">
                    #{t}
                  </span>
                ))}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
