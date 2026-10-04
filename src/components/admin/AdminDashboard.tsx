"use client";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { DocsCard } from "./DocsCard";
import { FoldersCard } from "./FoldersCard";
import { useDocs, useFolders } from "./queries";
import { UploadCard } from "./UploadCard";

export function AdminDashboard({ initialFolder }: { initialFolder: string | null }) {
  const folders = useFolders();
  const docs = useDocs();
  const [selected, setSelected] = useState<string | null>(initialFolder);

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
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      <div className="space-y-4">
        {/* Keyed so the upload target follows the folder picked on the left. */}
        <UploadCard key={selected ?? "root"} folders={folders.data} defaultFolder={selected ?? ""} />
        <FoldersCard folders={folders.data} docs={docs.data} selected={selected} onSelect={setSelected} />
      </div>
      <DocsCard docs={docs.data} folders={folders.data} selected={selected} />
    </div>
  );
}
