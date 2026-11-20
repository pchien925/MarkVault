"use client";
import { useRef, useState } from "react";
import { CheckCircle2, FileText, FileUp, Loader2, X, XCircle } from "lucide-react";
import { formatSize } from "@/components/docs/DocList";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import { FolderSelect } from "./FolderSelect";
import { useInvalidateLibrary } from "./queries";
import { TagSelect } from "./TagSelect";

interface UploadResult {
  created: DocRecord[];
  errors: { name: string; message: string }[];
}

const ACCEPT = ".md,.markdown,.txt,text/markdown,text/plain";

/**
 * Pick files (the system picker on phones) or drop them (desktop). Files are
 * staged first so the folder and tags can be set, then go up in one multipart
 * request; each succeeds or fails on its own.
 */
export function UploadDialog({
  open,
  onOpenChange,
  folders,
  defaultFolder,
  initialFiles = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: FolderView[];
  defaultFolder: string;
  initialFiles?: File[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const invalidate = useInvalidateLibrary();
  const [folderId, setFolderId] = useState(defaultFolder);
  const [tags, setTags] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function stage(list: FileList | File[]) {
    const added = [...list];
    if (added.length === 0) return;
    setResult(null);
    setError(null);
    // Re-picking the same file replaces it rather than listing it twice.
    setFiles((prev) => [...prev.filter((p) => !added.some((a) => a.name === p.name)), ...added]);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function upload() {
    if (files.length === 0) return;
    const form = new FormData();
    for (const f of files) form.append("files", f);
    form.set("folderId", folderId);
    form.set("tags", tags.join(","));
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/docs", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as { data?: UploadResult; message?: string } | null;
      if (body?.data) {
        setResult(body.data);
        setFiles([]);
      } else setError(body?.message ?? `Tải lên thất bại (${res.status}).`);
      await invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Tải lên Markdown</DialogTitle>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="upload-folder">Thư mục</Label>
            <FolderSelect id="upload-folder" folders={folders} value={folderId} onChange={setFolderId} />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="upload-tags">Tag</Label>
            <TagSelect id="upload-tags" value={tags} onChange={setTags} />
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
            stage(e.dataTransfer.files);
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
          <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => e.target.files && stage(e.target.files)} />
          <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={pending}>
            Chọn file
          </Button>
        </div>

        {files.length > 0 && (
          <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border text-sm">
            {files.map((f) => (
              <li key={f.name} className="flex items-center gap-2 py-1.5 pl-3 pr-1">
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatSize(f.size)}</span>
                <Button
                  variant="ghost"
                  size="iconSm"
                  onClick={() => setFiles((prev) => prev.filter((p) => p !== f))}
                  disabled={pending}
                  aria-label={`Bỏ ${f.name}`}
                  title="Bỏ"
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}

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
                <span className="min-w-0 [overflow-wrap:anywhere]">{e.message}</span>
              </li>
            ))}
          </ul>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {result && files.length === 0 ? "Xong" : "Huỷ"}
          </Button>
          {result && files.length === 0 ? (
            <Button onClick={() => inputRef.current?.click()}>
              <FileUp /> Tải thêm
            </Button>
          ) : (
            <Button onClick={upload} disabled={pending || files.length === 0}>
              {pending ? <Loader2 className="animate-spin" /> : <FileUp />}
              Tải lên{files.length > 0 && ` (${files.length})`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
