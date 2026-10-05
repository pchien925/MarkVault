"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocsCard } from "./DocsCard";
import { FolderFilter } from "./FolderFilter";
import { PageHeader } from "./PageHeader";
import { useDocs, useFolders } from "./queries";
import { UploadDialog } from "./UploadDialog";

const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;

/**
 * Files dragged anywhere onto the page show a drop overlay; dropping opens
 * the upload dialog with them staged. While the dialog is open its own
 * dropzone takes over, but a stray drop still must not navigate to the file.
 */
function usePageDrop(enabled: boolean, onDrop: (files: File[]) => void) {
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  });

  useEffect(() => {
    depth.current = 0;
    function enter(e: DragEvent) {
      if (!hasFiles(e) || !enabled) return;
      depth.current += 1;
      setDragging(true);
    }
    function leave(e: DragEvent) {
      if (!hasFiles(e) || !enabled) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    }
    function over(e: DragEvent) {
      if (hasFiles(e)) e.preventDefault();
    }
    function drop(e: DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      if (enabled && e.dataTransfer) onDropRef.current([...e.dataTransfer.files]);
    }
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [enabled]);

  return enabled && dragging;
}

export function DocsPage({ initialFolder }: { initialFolder: string | null }) {
  const router = useRouter();
  const folders = useFolders();
  const docs = useDocs();
  const [selected, setSelected] = useState<string | null>(initialFolder);
  // Mirrored into the URL so back/forward and shared links keep the folder.
  function select(folderId: string | null) {
    setSelected(folderId);
    router.replace(folderId ? `/admin/docs?folder=${encodeURIComponent(folderId)}` : "/admin/docs", { scroll: false });
  }
  // Bumped on every open so the dialog starts fresh.
  const [upload, setUpload] = useState<{ open: boolean; key: number; files: File[] }>({ open: false, key: 0, files: [] });
  const openUpload = (files: File[] = []) => setUpload((u) => ({ open: true, key: u.key + 1, files }));
  const dragging = usePageDrop(!upload.open, openUpload);

  if (folders.isPending || docs.isPending) {
    return (
      <div className="grid place-items-center py-20 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }
  if (folders.isError || docs.isError) {
    return <p className="text-destructive">{(folders.error ?? docs.error)?.message}</p>;
  }

  return (
    <>
      <PageHeader
        title="Tài liệu"
        actions={
          <Button size="sm" onClick={() => openUpload()} title="Tải lên Markdown">
            <FileUp /> Tải lên
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <FolderFilter
          folders={folders.data}
          docs={docs.data}
          selected={selected}
          onSelect={select}
          className="lg:sticky lg:top-5 lg:max-h-[calc(100dvh-2.5rem)] lg:overflow-y-auto"
        />
        <DocsCard docs={docs.data} folders={folders.data} selected={selected} onUpload={() => openUpload()} />
      </div>

      <UploadDialog
        key={upload.key}
        open={upload.open}
        onOpenChange={(open) => setUpload((u) => ({ ...u, open }))}
        folders={folders.data}
        defaultFolder={selected ?? ""}
        initialFiles={upload.files}
      />

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-overlay grid place-items-center bg-background/80 p-6 backdrop-blur-sm">
          <div className="flex size-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary text-primary">
            <FileUp className="size-10" />
            <p className="font-medium">Thả file .md để tải lên</p>
          </div>
        </div>
      )}
    </>
  );
}
