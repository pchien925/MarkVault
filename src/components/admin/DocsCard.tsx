"use client";
import { useState } from "react";
import Link from "next/link";
import { Eye, FileText, FileUp, FolderInput, Loader2, Pencil, Trash2, X } from "lucide-react";
import { formatDate, formatSize } from "@/components/docs/DocList";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/http";
import { foldDiacritics } from "@/lib/slug";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import { ConfirmButton } from "./ConfirmButton";
import { FolderSelect } from "./FolderSelect";
import { useInvalidateLibrary } from "./queries";
import { ShareButton } from "./ShareLinks";
import { TagSelect } from "./TagSelect";

function MoveDialog({ doc, folders, onClose }: { doc: DocRecord; folders: FolderView[]; onClose: () => void }) {
  const invalidate = useInvalidateLibrary();
  const [folderId, setFolderId] = useState(doc.folderId ?? "");
  const [tags, setTags] = useState<string[]>(doc.tags);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setPending(true);
    setError(null);
    try {
      await api(`/api/docs/${doc.id}`, {
        method: "PUT",
        json: { folderId: folderId || null, tags },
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
          <TagSelect id="move-tags" value={tags} onChange={setTags} />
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

type TagMode = "keep" | "add" | "remove" | "replace";

function BulkEditDialog({
  ids,
  folders,
  onClose,
  onDone,
}: {
  ids: string[];
  folders: FolderView[];
  onClose: () => void;
  onDone: () => void;
}) {
  const invalidate = useInvalidateLibrary();
  const [moveFolder, setMoveFolder] = useState(false);
  const [folderId, setFolderId] = useState("");
  const [tagMode, setTagMode] = useState<TagMode>("keep");
  const [tags, setTags] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nothing = !moveFolder && tagMode === "keep";

  async function save() {
    setPending(true);
    setError(null);
    try {
      await api("/api/docs/bulk", {
        method: "PATCH",
        json: {
          ids,
          ...(moveFolder && { folderId: folderId || null }),
          ...(tagMode !== "keep" && { tags: { mode: tagMode, values: tags } }),
        },
      });
      await invalidate();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="pr-8">Thư mục &amp; tag — {ids.length} tài liệu</DialogTitle>
        </DialogHeader>
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="size-4 accent-primary" checked={moveFolder} onChange={(e) => setMoveFolder(e.target.checked)} />
            Chuyển vào thư mục
          </label>
          <FolderSelect id="bulk-folder" folders={folders} value={folderId} onChange={setFolderId} disabled={!moveFolder} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bulk-tag-mode">Tag</Label>
          <Select id="bulk-tag-mode" value={tagMode} onChange={(e) => setTagMode(e.target.value as TagMode)}>
            <option value="keep">Giữ nguyên</option>
            <option value="add">Thêm tag</option>
            <option value="remove">Bỏ tag</option>
            <option value="replace">Thay toàn bộ tag</option>
          </Select>
          {tagMode !== "keep" && (
            <TagSelect value={tags} onChange={setTags} placeholder={tagMode === "replace" ? "Để trống để xoá hết tag" : "Chọn tag…"} />
          )}
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button onClick={save} disabled={pending || nothing}>
            {pending && <Loader2 className="animate-spin" />}
            Áp dụng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DocsCard({
  docs,
  folders,
  selected,
  onUpload,
}: {
  docs: DocRecord[];
  folders: FolderView[];
  selected: string | null;
  onUpload: () => void;
}) {
  const invalidate = useInvalidateLibrary();
  const [nameFilter, setNameFilter] = useState("");
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [moving, setMoving] = useState<DocRecord | null>(null);
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [bulkEditing, setBulkEditing] = useState(false);
  const folderName = new Map(folders.map((f) => [f.id, f.name]));
  const privateFolders = new Set(folders.filter((f) => f.isPrivate).map((f) => f.id));

  const needle = foldDiacritics(nameFilter.trim().toLowerCase());
  const filtering = !!needle || tagFilter.length > 0;
  const shown = docs.filter(
    (d) =>
      (selected === null || d.folderId === selected) &&
      (!needle || foldDiacritics(d.title.toLowerCase()).includes(needle)) &&
      tagFilter.every((t) => d.tags.includes(t)),
  );
  const heading = selected === null ? "Tất cả tài liệu" : (folderName.get(selected) ?? "Tài liệu");
  // Only what is on screen counts, so a filter or folder switch never acts on hidden docs.
  const picked = shown.filter((d) => checked.has(d.id)).map((d) => d.id);
  const allPicked = shown.length > 0 && picked.length === shown.length;

  function toggle(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <section className="min-w-0 space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">
          {heading} <span className="font-normal text-muted-foreground">({shown.length})</span>
        </h2>
        <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row sm:items-center">
          <Input
            value={nameFilter}
            onChange={(e) => setNameFilter(e.target.value)}
            placeholder="Lọc theo tên…"
            aria-label="Lọc theo tên"
            className="h-9 w-full sm:w-48"
          />
          <TagSelect
            value={tagFilter}
            onChange={setTagFilter}
            allowCreate={false}
            placeholder="Lọc theo tag…"
            className="min-h-9 w-full py-1 sm:w-56"
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
          <FileText className="size-8" />
          <p>{filtering ? "Không có tài liệu khớp bộ lọc." : "Chưa có tài liệu nào ở đây."}</p>
          {!filtering && (
            <Button size="sm" variant="outline" onClick={onUpload}>
              <FileUp /> Tải lên Markdown
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="sticky top-14 z-sticky lg:top-0 -mx-2 flex min-h-11 items-center gap-2 border-b bg-card px-2 py-1.5 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              aria-label="Chọn tất cả"
              checked={allPicked}
              ref={(el) => {
                if (el) el.indeterminate = picked.length > 0 && !allPicked;
              }}
              onChange={() => setChecked(allPicked ? new Set() : new Set(shown.map((d) => d.id)))}
            />
            {picked.length === 0 ? (
              <span className="text-muted-foreground">
                <span className="sm:hidden">Chọn nhiều để sửa hàng loạt</span>
                <span className="hidden sm:inline">Chọn để chuyển thư mục / đổi tag hàng loạt</span>
              </span>
            ) : (
              <>
                <span className="font-medium">Đã chọn {picked.length}</span>
                <Button size="sm" variant="outline" className="ml-auto" onClick={() => setBulkEditing(true)}>
                  <FolderInput /> Thư mục / tag
                </Button>
                <Button size="iconSm" variant="ghost" onClick={() => setChecked(new Set())} aria-label="Bỏ chọn" title="Bỏ chọn">
                  <X />
                </Button>
              </>
            )}
          </div>
          <ul className="-mx-2 divide-y">
            {shown.map((doc) => (
              <li key={doc.id} className="flex flex-col gap-2 px-2 py-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-primary sm:mt-0"
                    aria-label={`Chọn “${doc.title}”`}
                    checked={checked.has(doc.id)}
                    onChange={() => toggle(doc.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/edit/${doc.id}`} className="block truncate font-medium hover:underline">
                      {doc.title}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {selected === null && <span>{doc.folderId ? folderName.get(doc.folderId) : "Ngoài thư mục"}</span>}
                      <span>{formatDate(doc.updatedAt)}</span>
                      <span>{formatSize(doc.size)}</span>
                      {doc.tags.length > 0 && <span>#{doc.tags.join(" #")}</span>}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 pl-4 sm:pl-0">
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
                  <ShareButton
                    target={{
                      kind: "doc",
                      id: doc.id,
                      title: doc.title,
                      publicPath: doc.folderId && privateFolders.has(doc.folderId) ? undefined : `/d/${doc.slug}`,
                    }}
                    iconOnly
                  />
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
        </>
      )}

      {moving && <MoveDialog key={moving.id} doc={moving} folders={folders} onClose={() => setMoving(null)} />}
      {bulkEditing && picked.length > 0 && (
        <BulkEditDialog
          ids={picked}
          folders={folders}
          onClose={() => setBulkEditing(false)}
          onDone={() => {
            setBulkEditing(false);
            setChecked(new Set());
          }}
        />
      )}
    </section>
  );
}
