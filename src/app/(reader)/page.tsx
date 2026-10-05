import Link from "next/link";
import { Tag, Upload, X } from "lucide-react";
import { DocList } from "@/components/docs/DocList";
import { FolderGrid } from "@/components/docs/FolderGrid";
import { ReaderShelves } from "@/components/docs/ReaderLibrary";
import { Button } from "@/components/ui/button";
import { loadLibrary } from "@/services/library";

type Props = { searchParams: Promise<{ tag?: string }> };

export default async function HomePage({ searchParams }: Props) {
  const { tag } = await searchParams;
  const { folderViews, readableDocs, ctx } = await loadLibrary();
  const counts: Record<string, number> = {};
  for (const d of readableDocs) if (d.folderId) counts[d.folderId] = (counts[d.folderId] ?? 0) + 1;

  if (tag) {
    const tagged = readableDocs.filter((d) => d.tags.includes(tag));
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:px-10">
        <div className="flex items-center gap-3">
          <h1 className="inline-flex items-center gap-2 text-2xl font-bold">
            <Tag className="size-5 text-muted-foreground" /> {tag}
          </h1>
          <Button variant="ghost" size="sm" asChild className="ml-auto">
            <Link href="/">
              <X /> Bỏ lọc
            </Link>
          </Button>
        </div>
        <DocList docs={tagged} folders={folderViews} showFolder empty="Không có tài liệu nào với tag này." />
      </div>
    );
  }

  const rootFolders = folderViews.filter((f) => f.parentId === null);
  const rootDocs = readableDocs.filter((d) => d.folderId === null);
  const recent = readableDocs.slice(0, 10);
  const folderName = new Map(folderViews.map((f) => [f.id, f.name]));
  const shelfDocs = readableDocs.map((d) => ({
    slug: d.slug,
    title: d.title,
    folderName: d.folderId ? folderName.get(d.folderId) : undefined,
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-6 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Tài liệu</h1>
        {ctx.isAdmin && (
          <Button size="sm" asChild className="ml-auto">
            <Link href="/admin">
              <Upload /> Tải lên
            </Link>
          </Button>
        )}
      </div>

      <ReaderShelves docs={shelfDocs} />

      {rootFolders.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Thư mục</h2>
          <FolderGrid folders={rootFolders} counts={counts} />
        </section>
      )}

      {rootDocs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Ngoài thư mục</h2>
          <DocList docs={rootDocs} />
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Mới cập nhật</h2>
        <DocList
          docs={recent}
          folders={folderViews}
          showFolder
          empty={ctx.isAdmin ? "Chưa có tài liệu. Vào trang quản lý để tải lên." : "Chưa có tài liệu công khai."}
        />
      </section>
    </div>
  );
}
