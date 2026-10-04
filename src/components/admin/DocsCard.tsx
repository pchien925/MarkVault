"use client";
import { useState } from "react";
import Link from "next/link";
import { Eye, FolderInput, Loader2, Pencil, Trash2 } from "lucide-react";
import { formatDate, formatSize } from "@/components/docs/DocList";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/http";
import { foldDiacritics } from "@/lib/slug";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import { ConfirmButton } from "./ConfirmButton";
import { FolderSelect } from "./FolderSelect";
import { useInvalidateLibrary } from "./queries";

function MoveDialog({ doc, folders, onClose }: { doc: DocRecord; folders: FolderView[]; onClose: () => void }) {
  const invalidate = useInvalidateLibrary();
  const [folderId, setFolderId] = useState(doc.folderId ?? "");
  const [tags, setTags] = useState(doc.tags.join(", "));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setPending(true);
    setError(null);
    try {
      await api(`/api/docs/${doc.id}`, {
        method: "PUT",
        json: { folderId: folderId || null, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) },
      });
      await invalidate();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="pr-8">Thư mục &amp; tag — {doc.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="move-folder">Thư mục</Label>
          <FolderSelect id="move-folder" folders={folders} value={folderId} onChange={setFolderId} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="move-tags">Tag</Label>
          <Input id="move-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="cách nhau bằng dấu phẩy" />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Lưu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DocsCard({ docs, folders, selected }: { docs: DocRecord[]; folders: FolderView[]; selected: string | null }) {
  const invalidate = useInvalidateLibrary();
  const [filter, setFilter] = useState("");
  const [moving, setMoving] = useState<DocRecord | null>(null);
  const folderName = new Map(folders.map((f) => [f.id, f.name]));

  const needle = foldDiacritics(filter.trim().toLowerCase());
  const shown = docs.filter(
    (d) =>
      (selected === null || d.folderId === selected) &&
      (!needle || foldDiacritics(`${d.title} ${d.tags.join(" ")}`.toLowerCase()).includes(needle)),
  );
  const heading = selected === null ? "Tất cả tài liệu" : (folderName.get(selected) ?? "Tài liệu");

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">
          {heading} <span className="font-normal text-muted-foreground">({shown.length})</span>
        </h2>
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Lọc theo tên, tag…" className="h-9 sm:ml-auto sm:w-56" />
      </div>

      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Không có tài liệu.</p>
      ) : (
        <ul className="-mx-2 divide-y">
          {shown.map((doc) => (
            <li key={doc.id} className="flex flex-col gap-2 px-2 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/edit/${doc.id}`} className="block truncate font-medium hover:underline">
                  {doc.title}
                </Link>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {selected === null && <span>{doc.folderId ? folderName.get(doc.folderId) : "Ngoài thư mục"}</span>}
                  <span>{formatDate(doc.updatedAt)}</span>
                  <span>{formatSize(doc.size)}</span>
                  {doc.tags.length > 0 && <span>#{doc.tags.join(" #")}</span>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="ghost" size="iconSm" asChild>
                  <Link href={`/d/${doc.slug}`} aria-label="Xem" title="Xem">
                    <Eye />
                  </Link>
                </Button>
                <Button variant="ghost" size="iconSm" asChild>
                  <Link href={`/admin/edit/${doc.id}`} aria-label="Sửa" title="Sửa">
                    <Pencil />
                  </Link>
                </Button>
                <Button variant="ghost" size="iconSm" onClick={() => setMoving(doc)} aria-label="Đổi thư mục / tag" title="Đổi thư mục / tag">
                  <FolderInput />
                </Button>
                <ConfirmButton
                  variant="ghost"
                  size="iconSm"
                  className="text-destructive"
                  aria-label="Xoá"
                  title="Xoá"
                  confirmTitle={`Xoá “${doc.title}”?`}
                  description="Tài liệu và ảnh chỉ nó dùng sẽ bị xoá vĩnh viễn."
                  onConfirm={async () => {
                    await api(`/api/docs/${doc.id}`, { method: "DELETE" });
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

      {moving && <MoveDialog key={moving.id} doc={moving} folders={folders} onClose={() => setMoving(null)} />}
    </section>
  );
}
