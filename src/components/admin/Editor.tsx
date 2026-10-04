"use client";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bold,
  Code,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  Loader2,
  PenLine,
  Quote,
  Save,
} from "lucide-react";
import { MarkdownView } from "@/components/markdown/MarkdownView";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/http";
import { cn } from "@/lib/cn";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import { FolderSelect } from "./FolderSelect";

/** gray-matter is server-side; the preview only needs the frontmatter gone. */
function stripFrontmatter(md: string): string {
  return md.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, "");
}

type Wrap = { before: string; after?: string; placeholder: string; linePrefix?: boolean };

const TOOLS: { label: string; icon: typeof Bold; wrap: Wrap }[] = [
  { label: "Đậm", icon: Bold, wrap: { before: "**", after: "**", placeholder: "chữ đậm" } },
  { label: "Nghiêng", icon: Italic, wrap: { before: "_", after: "_", placeholder: "chữ nghiêng" } },
  { label: "Tiêu đề", icon: Heading2, wrap: { before: "## ", placeholder: "Tiêu đề", linePrefix: true } },
  { label: "Liên kết", icon: Link2, wrap: { before: "[", after: "](https://)", placeholder: "liên kết" } },
  { label: "Code", icon: Code, wrap: { before: "`", after: "`", placeholder: "code" } },
  { label: "Danh sách", icon: List, wrap: { before: "- ", placeholder: "mục", linePrefix: true } },
  { label: "Việc cần làm", icon: ListChecks, wrap: { before: "- [ ] ", placeholder: "việc", linePrefix: true } },
  { label: "Trích dẫn", icon: Quote, wrap: { before: "> ", placeholder: "trích dẫn", linePrefix: true } },
];

export function Editor({
  doc,
  initialContent,
  folders,
  defaultFolderId = "",
}: {
  doc?: DocRecord;
  initialContent: string;
  folders: FolderView[];
  defaultFolderId?: string;
}) {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [content, setContent] = useState(initialContent);
  const [title, setTitle] = useState(doc?.title ?? "");
  const [folderId, setFolderId] = useState(doc?.folderId ?? defaultFolderId);
  const [tags, setTags] = useState(doc?.tags.join(", ") ?? "");
  const [saved, setSaved] = useState({ content: initialContent, title: doc?.title ?? "", folderId: doc?.folderId ?? defaultFolderId, tags: doc?.tags.join(", ") ?? "" });
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const preview = useDeferredValue(content);
  const dirty = content !== saved.content || title !== saved.title || folderId !== saved.folderId || tags !== saved.tags;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Replaces the selection, keeping undo history where the browser supports it. */
  function insert(text: string, selectFrom?: number, selectTo?: number) {
    const el = textareaRef.current;
    if (!el) return setContent((c) => c + text);
    el.focus();
    const start = el.selectionStart;
    if (!document.execCommand?.("insertText", false, text)) {
      setContent((c) => c.slice(0, start) + text + c.slice(el.selectionEnd));
    }
    if (selectFrom !== undefined) {
      requestAnimationFrame(() => el.setSelectionRange(start + selectFrom, start + (selectTo ?? selectFrom)));
    }
  }

  function applyTool({ before, after = "", placeholder, linePrefix }: Wrap) {
    const el = textareaRef.current;
    if (!el) return;
    if (linePrefix) {
      // Move the selection start to the beginning of its line.
      const lineStart = content.lastIndexOf("\n", el.selectionStart - 1) + 1;
      el.setSelectionRange(lineStart, el.selectionEnd);
    }
    const selected = content.slice(el.selectionStart, el.selectionEnd);
    if (linePrefix && selected) {
      insert(selected.split("\n").map((l) => before + l).join("\n"));
      return;
    }
    const inner = selected || placeholder;
    insert(before + inner + after, before.length, before.length + inner.length);
  }

  async function uploadImages(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) return;
    setUploading((n) => n + images.length);
    for (const file of images) {
      try {
        const form = new FormData();
        // A pasted screenshot may arrive without a name; the server renames it anyway.
        form.set("file", file, file.name || "anh.png");
        form.set("folderId", folderId);
        const { url, alt } = await api<{ url: string; alt: string }>("/api/media", { method: "POST", body: form });
        insert(`![${alt}](${url})\n`);
      } catch (err) {
        setMessage({ kind: "error", text: err instanceof Error ? err.message : String(err) });
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setMessage(null);
    const body = {
      content,
      title: title.trim() || undefined,
      folderId: folderId || null,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
    };
    try {
      if (doc) {
        const updated = await api<DocRecord>(`/api/docs/${doc.id}`, { method: "PUT", json: body });
        setTitle(updated.title);
        setSaved({ content, title: updated.title, folderId, tags });
        setMessage({ kind: "ok", text: "Đã lưu." });
        router.refresh();
      } else {
        const created = await api<DocRecord>("/api/docs", { method: "POST", json: body });
        setSaved({ content, title, folderId, tags });
        router.replace(`/admin/edit/${created.id}`);
      }
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="doc-title">Tiêu đề</Label>
          <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tự lấy từ dòng # đầu tiên" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="doc-folder">Thư mục</Label>
          <FolderSelect id="doc-folder" folders={folders} value={folderId} onChange={setFolderId} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="doc-tags">Tag</Label>
          <Input id="doc-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="cách nhau bằng dấu phẩy" />
        </div>
      </div>

      <div className="sticky top-14 z-30 -mx-3 flex flex-wrap items-center gap-1 border-y bg-background/95 px-3 py-2 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        <div className="mr-1 inline-flex rounded-md border p-0.5 lg:hidden">
          {(["write", "preview"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-sm",
                tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {t === "write" ? <PenLine className="size-4" /> : <Eye className="size-4" />}
              {t === "write" ? "Viết" : "Xem"}
            </button>
          ))}
        </div>
        <div className={cn("flex flex-wrap items-center gap-0.5", tab === "preview" && "max-lg:hidden")}>
          {TOOLS.map(({ label, icon: Icon, wrap }) => (
            <Button key={label} type="button" variant="ghost" size="iconSm" onClick={() => applyTool(wrap)} aria-label={label} title={label}>
              <Icon />
            </Button>
          ))}
          <Button type="button" variant="ghost" size="iconSm" onClick={() => fileRef.current?.click()} aria-label="Chèn ảnh" title="Chèn ảnh">
            {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void uploadImages([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>
        <div className="ml-auto flex items-center gap-2">
          {message && (
            <span className={cn("hidden text-sm sm:inline", message.kind === "error" ? "text-destructive" : "text-emerald-600")}>
              {message.text}
            </span>
          )}
          {doc && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/d/${doc.slug}`}>
                <Eye /> <span className="hidden sm:inline">Xem</span>
              </Link>
            </Button>
          )}
          <Button size="sm" onClick={save} disabled={saving || (!dirty && !!doc)} title="Lưu (Ctrl+S)">
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            {dirty || !doc ? "Lưu" : "Đã lưu"}
          </Button>
        </div>
      </div>
      {message && (
        <p className={cn("text-sm sm:hidden", message.kind === "error" ? "text-destructive" : "text-emerald-600")}>{message.text}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            if (files.some((f) => f.type.startsWith("image/"))) {
              e.preventDefault();
              void uploadImages(files);
            }
          }}
          onDrop={(e) => {
            const files = [...e.dataTransfer.files];
            if (files.length) {
              e.preventDefault();
              void uploadImages(files);
            }
          }}
          spellCheck={false}
          placeholder={"# Tiêu đề\n\nViết markdown ở đây… Dán hoặc kéo thả ảnh để chèn."}
          className={cn(
            "min-h-[60dvh] w-full resize-y rounded-xl border bg-card p-4 font-mono text-[15px] leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-[70dvh] lg:text-sm",
            tab === "preview" && "max-lg:hidden",
          )}
        />
        <div className={cn("min-h-[60dvh] overflow-auto rounded-xl border bg-card p-4 sm:p-6 lg:max-h-[70dvh] lg:min-h-[70dvh]", tab === "write" && "max-lg:hidden")}>
          {preview.trim() ? (
            <MarkdownView content={stripFrontmatter(preview)} className="prose-sm sm:prose-base" />
          ) : (
            <p className="text-sm text-muted-foreground">Bản xem trước sẽ hiện ở đây.</p>
          )}
        </div>
      </div>
    </div>
  );
}
