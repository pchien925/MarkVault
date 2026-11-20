"use client";
import { useState } from "react";
import Link from "next/link";
import { Folder, FolderPlus, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";
import type { FolderView } from "@/services/folders/types";
import { ConfirmButton } from "./ConfirmButton";
import { FolderDialog } from "./FolderDialog";
import { isSubtreePublic } from "@/services/folders/tree";
import { ShareButton } from "./ShareLinks";
import { AccessIcon, accessTitle, folderDepth } from "./folder-access";
import { PageHeader } from "./PageHeader";
import { useDocs, useFolders, useInvalidateLibrary } from "./queries";

type DialogState = { kind: "create"; parentId: string } | { kind: "edit"; folder: FolderView } | null;

export function FoldersManager() {
  const folders = useFolders();
  const docs = useDocs();
  const invalidate = useInvalidateLibrary();
  const [dialog, setDialog] = useState<DialogState>(null);

  const header = (
    <PageHeader
      title="Thư mục"
      actions={
        <Button size="sm" onClick={() => setDialog({ kind: "create", parentId: "" })} disabled={!folders.data}>
          <FolderPlus /> Thêm thư mục
        </Button>
      }
    />
  );

  if (folders.isPending || docs.isPending) {
    return (
      <>
        {header}
        <div className="grid place-items-center py-20 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
        </div>
      </>
    );
  }
  if (folders.isError || docs.isError) {
    return <p className="text-destructive">{(folders.error ?? docs.error)?.message}</p>;
  }

  const count = (id: string) => docs.data.filter((d) => d.folderId === id).length;
  const privateIds = new Set(folders.data.filter((f) => f.isPrivate).map((f) => f.id));

  return (
    <>
      {header}
      <section className="rounded-xl border bg-card p-2 sm:p-3">
        {folders.data.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
            <Folder className="size-8" />
            <p>Chưa có thư mục nào.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {folders.data.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-2.5 text-sm">
                <div className="flex min-w-0 flex-1 items-center gap-1.5" style={{ paddingLeft: `${folderDepth(f) * 1.25}rem` }}>
                  <Folder className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium">{f.name}</span>
                </div>
                <span className="flex w-40 items-center gap-1.5 text-xs text-muted-foreground">
                  <AccessIcon folder={f} />
                  {accessTitle(f)}
                </span>
                <Link
                  href={`/admin/docs?folder=${encodeURIComponent(f.id)}`}
                  className="w-20 text-xs tabular-nums text-muted-foreground hover:text-foreground hover:underline"
                  title="Xem tài liệu trong thư mục"
                >
                  {count(f.id)} tài liệu
                </Link>
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="iconSm" onClick={() => setDialog({ kind: "create", parentId: f.id })} aria-label={`Thêm thư mục con trong ${f.name}`} title="Thêm thư mục con">
                    <Plus />
                  </Button>
                  <ShareButton
                    target={{
                      kind: "folder",
                      id: f.id,
                      title: f.name,
                      publicPath: isSubtreePublic(folders.data, f.id, (id) => privateIds.has(id)) ? `/f/${f.path}` : undefined,
                    }}
                    iconOnly
                  />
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
                      await invalidate();
                    }}
                  >
                    <Trash2 />
                  </ConfirmButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {dialog && (
        <FolderDialog
          key={dialog.kind === "edit" ? dialog.folder.id : `new-${dialog.parentId}`}
          open
          onOpenChange={(open) => !open && setDialog(null)}
          folders={folders.data}
          folder={dialog.kind === "edit" ? dialog.folder : undefined}
          defaultParentId={dialog.kind === "create" ? dialog.parentId : undefined}
        />
      )}
    </>
  );
}
