import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Upload } from "lucide-react";
import { Breadcrumbs } from "@/components/docs/Breadcrumbs";
import { DocList } from "@/components/docs/DocList";
import { FolderGrid } from "@/components/docs/FolderGrid";
import { ShareButton } from "@/components/admin/ShareLinks";
import { RelockButton, UnlockPanel } from "@/components/docs/UnlockPanel";
import { Button } from "@/components/ui/button";
import { siblings } from "@/services/docs/order";
import { findFolderByPath, folderChain } from "@/services/folders/folders.store";
import { isSubtreePublic } from "@/services/folders/tree";
import { loadLibrary } from "@/services/library";

type Props = { params: Promise<{ path: string[] }> };

async function load(path: string[]) {
  const library = await loadLibrary();
  const folder = findFolderByPath(library.folders, path.map(decodeURIComponent));
  if (!folder) return null;
  // `undefined` for a folder hidden inside a locked one (see `toFolderViews`):
  // its link still works — it asks for the password — but its name stays hidden.
  const view = library.folderViews.find((v) => v.id === folder.id);
  return { library, folder, view, locked: !library.access.canRead(folder.id) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load((await params).path);
  if (!found) return {};
  if (!found.view) return { title: "Nội dung được bảo vệ", robots: { index: false } };
  return { title: found.folder.name, robots: found.view.isPrivate ? { index: false, follow: false } : undefined };
}

export default async function FolderPage({ params }: Props) {
  const found = await load((await params).path);
  if (!found) notFound();
  const { library, folder, view, locked } = found;

  const visible = new Set(library.folderViews.map((v) => v.id));
  const chain = folderChain(library.folders, folder.id).filter((f) => visible.has(f.id));
  const crumbs = chain.map((f, i) => ({
    label: f.name,
    href:
      f.id !== folder.id
        ? `/f/${chain
            .slice(0, i + 1)
            .map((c) => c.slug)
            .join("/")}`
        : undefined,
  }));

  const policy = library.access.policyOf(folder.id);
  if (locked || !view) {
    const governing = policy.isPrivate ? library.folderViews.find((f) => f.id === policy.folderId) : undefined;
    return (
      <div className="px-4 py-6 sm:px-6 lg:px-10">
        <Breadcrumbs items={crumbs} />
        <UnlockPanel
          folderId={policy.isPrivate && policy.hasPassword ? policy.folderId : null}
          folderName={governing?.name ?? (view ? folder.name : "")}
        />
      </div>
    );
  }

  const subfolders = library.folderViews.filter((f) => f.parentId === folder.id);
  const docs = siblings(library.readableDocs, folder.id);
  const counts: Record<string, number> = {};
  for (const d of library.readableDocs) if (d.folderId) counts[d.folderId] = (counts[d.folderId] ?? 0) + 1;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:px-10">
      <div className="space-y-3">
        <Breadcrumbs items={crumbs} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{folder.name}</h1>
          {view.isPrivate && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              Riêng tư
            </span>
          )}
          <span className="ml-auto flex gap-2">
            {policy.isPrivate && !library.ctx.isAdmin && <RelockButton folderId={policy.folderId} />}
            {library.ctx.isAdmin && (
              <ShareButton
                target={{
                  kind: "folder",
                  id: folder.id,
                  title: folder.name,
                  publicPath: isSubtreePublic(library.folders, folder.id, (id) => library.access.policyOf(id).isPrivate)
                    ? `/f/${view.path}`
                    : undefined,
                }}
              />
            )}
            {library.ctx.isAdmin && (
              <Button size="sm" asChild>
                <Link href={`/admin/docs?folder=${folder.id}`}>
                  <Upload /> Tải lên
                </Link>
              </Button>
            )}
          </span>
        </div>
      </div>
      {subfolders.length > 0 && <FolderGrid folders={subfolders} counts={counts} />}
      <DocList docs={docs} empty="Thư mục này chưa có tài liệu." />
    </div>
  );
}
