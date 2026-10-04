"use client";
import { useState } from "react";
import { CornerLeftUp, FolderPlus, Globe, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";
import { cn } from "@/lib/cn";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import { ConfirmButton } from "./ConfirmButton";
import { FolderDialog } from "./FolderDialog";
import { useInvalidateLibrary } from "./queries";

function AccessBadge({ folder }: { folder: FolderView }) {
  if (folder.access === "private") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
        <Lock className="size-3" /> Riêng tư
      </span>
    );
  }
  if (folder.access === "public") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
        <Globe className="size-3" /> Công khai
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
      <CornerLeftUp className="size-3" /> Kế thừa ({folder.isPrivate ? "riêng tư" : "công khai"})
    </span>
  );
}

type DialogState = { kind: "create"; parentId: string } | { kind: "edit"; folder: FolderView } | null;

export function FoldersCard({
  folders,
  docs,
  selected,
  onSelect,
}: {
  folders: FolderView[];
  docs: DocRecord[];
  selected: string | null;
  onSelect: (folderId: string | null) => void;
}) {
  const invalidate = useInvalidateLibrary();
  const [dialog, setDialog] = useState<DialogState>(null);
  const count = (id: string) => docs.filter((d) => d.folderId === id).length;

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">Thư mục</h2>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => setDialog({ kind: "create", parentId: "" })}>
          <FolderPlus /> Thêm
        </Button>
      </div>

      <ul className="-mx-2">
        <li>
          <button
            type="button"
            onClick={() => onSelect(null)}
            className={cn("w-full cursor-pointer rounded-md px-2 py-2 text-left text-sm hover:bg-muted", selected === null && "bg-accent text-accent-foreground")}
          >
            Tất cả tài liệu <span className="text-muted-foreground">({docs.length})</span>
          </button>
        </li>
        {folders.map((f) => (
          <li
            key={f.id}
            className={cn("group flex items-center gap-1 rounded-md hover:bg-muted", selected === f.id && "bg-accent text-accent-foreground hover:bg-accent")}
            style={{ paddingLeft: `${(f.path.split("/").length - 1) * 1}rem` }}
          >
            <button type="button" onClick={() => onSelect(f.id)} className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 px-2 py-2 text-left text-sm">
              <span className="truncate font-medium">{f.name}</span>
              <span className="text-xs text-muted-foreground">({count(f.id)})</span>
              <AccessBadge folder={f} />
            </button>
            <div className="flex shrink-0 items-center">
              <Button variant="ghost" size="iconSm" onClick={() => setDialog({ kind: "create", parentId: f.id })} aria-label={`Thêm thư mục con trong ${f.name}`} title="Thêm thư mục con">
                <Plus />
              </Button>
              <Button variant="ghost" size="iconSm" onClick={() => setDialog({ kind: "edit", folder: f })} aria-label={`Sửa ${f.name}`} title="Sửa">
                <Pencil />
              </Button>
              <ConfirmButton
                variant="ghost"
                size="iconSm"
                aria-label={`Xoá ${f.name}`}
                title="Xoá"
                className="text-destructive"
                confirmTitle={`Xoá thư mục “${f.name}”?`}
                description="Chỉ xoá được thư mục trống (không còn tài liệu hay thư mục con)."
                onConfirm={async () => {
                  await api(`/api/folders/${f.id}`, { method: "DELETE" });
                  if (selected === f.id) onSelect(null);
                  await invalidate();
                }}
              >
                <Trash2 />
              </ConfirmButton>
            </div>
          </li>
        ))}
      </ul>

      {dialog && (
        <FolderDialog
          key={dialog.kind === "edit" ? dialog.folder.id : `new-${dialog.parentId}`}
          open
          onOpenChange={(open) => !open && setDialog(null)}
          folders={folders}
          folder={dialog.kind === "edit" ? dialog.folder : undefined}
          defaultParentId={dialog.kind === "create" ? dialog.parentId : undefined}
        />
      )}
    </section>
  );
}
