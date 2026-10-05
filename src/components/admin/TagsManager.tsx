"use client";
import { useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/http";
import type { TagView } from "@/services/tags/types";
import { ConfirmButton } from "./ConfirmButton";
import { PageHeader } from "./PageHeader";
import { useInvalidateLibrary, useTags } from "./queries";

/** Create a tag (`tag` unset) or rename one — a rename follows it onto every doc. */
function TagDialog({ tag, onClose }: { tag?: TagView; onClose: () => void }) {
  const invalidate = useInvalidateLibrary();
  const [name, setName] = useState(tag?.name ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (tag) await api(`/api/tags/${encodeURIComponent(tag.name)}`, { method: "PATCH", json: { name } });
      else await api("/api/tags", { method: "POST", json: { name } });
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
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{tag ? "Đổi tên tag" : "Tag mới"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="tag-name">Tên</Label>
            <Input id="tag-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus required />
            {tag && tag.count > 0 && (
              <p className="text-xs text-muted-foreground">Tên mới sẽ được cập nhật trên {tag.count} tài liệu.</p>
            )}
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Huỷ
            </Button>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending && <Loader2 className="animate-spin" />}
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type DialogState = { kind: "create" } | { kind: "edit"; tag: TagView } | null;

export function TagsManager() {
  const tags = useTags();
  const invalidate = useInvalidateLibrary();
  const [dialog, setDialog] = useState<DialogState>(null);

  const header = (
    <PageHeader
      title="Tag"
      actions={
        <Button size="sm" onClick={() => setDialog({ kind: "create" })}>
          <Plus /> Thêm tag
        </Button>
      }
    />
  );

  if (tags.isPending) {
    return (
      <>
        {header}
        <div className="grid place-items-center py-20 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
        </div>
      </>
    );
  }
  if (tags.isError) return <p className="text-destructive">{tags.error.message}</p>;

  return (
    <>
      {header}
      <section className="rounded-xl border bg-card p-2 sm:p-3">
        {tags.data.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
            <Tag className="size-8" />
            <p>Chưa có tag nào.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {tags.data.map((t) => (
              <li key={t.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-2.5 text-sm">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <Tag className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium">{t.name}</span>
                </div>
                <Link
                  href={`/?tag=${encodeURIComponent(t.name)}`}
                  className="w-20 text-xs tabular-nums text-muted-foreground hover:text-foreground hover:underline"
                  title="Xem tài liệu có tag này"
                >
                  {t.count} tài liệu
                </Link>
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="iconSm" onClick={() => setDialog({ kind: "edit", tag: t })} aria-label={`Đổi tên ${t.name}`} title="Đổi tên">
                    <Pencil />
                  </Button>
                  <ConfirmButton
                    variant="ghost"
                    size="iconSm"
                    aria-label={`Xoá ${t.name}`}
                    title="Xoá"
                    className="text-destructive"
                    confirmTitle={`Xoá tag “${t.name}”?`}
                    description={t.count > 0 ? `Tag sẽ bị gỡ khỏi ${t.count} tài liệu.` : "Tag chưa được tài liệu nào dùng."}
                    onConfirm={async () => {
                      await api(`/api/tags/${encodeURIComponent(t.name)}`, { method: "DELETE" });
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
        <TagDialog
          key={dialog.kind === "edit" ? dialog.tag.name : "new"}
          tag={dialog.kind === "edit" ? dialog.tag : undefined}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
