"use client";
import { useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import { FolderSelect } from "./FolderSelect";
import { useInvalidateLibrary } from "./queries";

interface UploadResult {
  created: DocRecord[];
  errors: { name: string; message: string }[];
}

const ACCEPT = ".md,.markdown,.txt,text/markdown,text/plain";

/**
 * Pick files (the system picker on phones) or drop them (desktop). Files go
 * up in one multipart request; each succeeds or fails on its own.
 */
export function UploadCard({ folders, defaultFolder }: { folders: FolderView[]; defaultFolder: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const invalidate = useInvalidateLibrary();
  const [folderId, setFolderId] = useState(defaultFolder);
  const [tags, setTags] = useState("");
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList | File[]) {
    const list = [...files];
    if (list.length === 0) return;
    const form = new FormData();
    for (const f of list) form.append("files", f);
    form.set("folderId", folderId);
    form.set("tags", tags);
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/docs", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as { data?: UploadResult; message?: string } | null;
      if (body?.data) setResult(body.data);
      else setError(body?.message ?? `Tải lên thất bại (${res.status}).`);
      await invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="font-semibold">Tải lên Markdown</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="upload-folder">Thư mục</Label>
          <FolderSelect id="upload-folder" folders={folders} value={folderId} onChange={setFolderId} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="upload-tags">Tag (cách nhau bằng dấu phẩy)</Label>
          <Input id="upload-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ví dụ: ghi-chu, du-an" />
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors",
          dragging ? "border-primary bg-accent" : "border-input",
        )}
      >
        <FileUp className="size-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          <span className="hidden sm:inline">Kéo thả file .md vào đây, hoặc chọn một hay nhiều file từ máy</span>
          <span className="sm:hidden">Chọn một hay nhiều file .md từ máy</span>
        </p>
        <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
        <Button type="button" onClick={() => inputRef.current?.click()} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <FileUp />}
          Chọn file
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {result && (
        <ul className="space-y-1 text-sm">
          {result.created.map((d) => (
            <li key={d.id} className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              <a href={`/d/${d.slug}`} className="truncate underline-offset-2 hover:underline">
                {d.title}
              </a>
            </li>
          ))}
          {result.errors.map((e) => (
            <li key={e.name} className="flex items-center gap-2 text-destructive">
              <XCircle className="size-4 shrink-0" />
              {e.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
