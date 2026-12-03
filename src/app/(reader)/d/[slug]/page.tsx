import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { ShareButton } from "@/components/admin/ShareLinks";
import { Breadcrumbs } from "@/components/docs/Breadcrumbs";
import { DocPager } from "@/components/docs/DocPager";
import { formatDate } from "@/components/docs/DocList";
import { FavoriteButton, TrackVisit } from "@/components/docs/ReaderLibrary";
import { RelockButton, UnlockPanel } from "@/components/docs/UnlockPanel";
import { extractHeadings } from "@/components/markdown/headings";
import { ImageLightbox } from "@/components/markdown/ImageLightbox";
import { MarkdownView } from "@/components/markdown/MarkdownView";
import { BackToTop, FontSizeButtons, PrintButton, ReaderFont, ReadingProgress } from "@/components/markdown/ReaderControls";
import { TocButton, TocSidebar } from "@/components/markdown/Toc";
import { Button } from "@/components/ui/button";
import { formatRelative, readingMinutes } from "@/lib/reading";
import { readDocContent } from "@/services/docs/docs.store";
import { prevNext } from "@/services/docs/order";
import { parseMarkdown } from "@/services/docs/parse";
import { folderChain } from "@/services/folders/folders.store";
import { loadLibrary } from "@/services/library";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const library = await loadLibrary();
  const doc = library.docs.find((d) => d.slug === decodeURIComponent(slug));
  if (!doc) return null;
  const policy = library.access.policyOf(doc.folderId);
  return { library, doc, policy, readable: library.access.canRead(doc.folderId) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load((await params).slug);
  if (!found) return {};
  // A locked doc must not leak its title through the tab or link previews.
  if (!found.readable) return { title: "Nội dung được bảo vệ", robots: { index: false } };
  return { title: found.doc.title, robots: found.policy.isPrivate ? { index: false, follow: false } : undefined };
}

export default async function DocPage({ params }: Props) {
  const found = await load((await params).slug);
  if (!found) notFound();
  const { library, doc, policy, readable } = found;

  const chain = folderChain(library.folders, doc.folderId);
  if (!readable) {
    const governing = policy.isPrivate ? library.folders.find((f) => f.id === policy.folderId) : undefined;
    return (
      <div className="px-4 py-6">
        <UnlockPanel
          folderId={policy.isPrivate && policy.hasPassword ? policy.folderId : null}
          folderName={governing?.name ?? ""}
        />
      </div>
    );
  }

  const { body } = parseMarkdown(await readDocContent(doc.id));
  const headings = extractHeadings(body);
  const { prev, next } = prevNext(library.readableDocs, doc);
  const hasOwnTitle = /^\s{0,3}#\s+\S/m.test(body);
  const crumbs = chain.map((f, i) => ({
    label: f.name,
    href: `/f/${chain
      .slice(0, i + 1)
      .map((c) => c.slug)
      .join("/")}`,
  }));

  return (
    <div className="flex gap-10 px-4 py-6 sm:px-6 lg:px-10 print:block print:p-0">
      <ReadingProgress />
      <TrackVisit slug={doc.slug} />
      <article className="mx-auto w-full min-w-0 max-w-3xl print:max-w-none">
        <div className="mb-6 space-y-3 border-b pb-4">
          <Breadcrumbs items={[...crumbs, { label: doc.title }]} />
          {!hasOwnTitle && <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{doc.title}</h1>}
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              ~{readingMinutes(body)} phút đọc · cập nhật{" "}
              <time dateTime={doc.updatedAt} title={formatDate(doc.updatedAt)}>
                <span className="print:hidden">{formatRelative(doc.updatedAt)}</span>
                <span className="hidden print:inline">{formatDate(doc.updatedAt)}</span>
              </time>
            </span>
            {doc.tags.map((t) => (
              <Link key={t} href={`/?tag=${encodeURIComponent(t)}`} className="rounded-full bg-muted px-2 py-0.5 hover:text-foreground">
                #{t}
              </Link>
            ))}
            <span className="ml-auto flex items-center gap-2 print:hidden">
              {policy.isPrivate && !library.ctx.isAdmin && <RelockButton folderId={policy.folderId} />}
              {library.ctx.isAdmin && (
                <ShareButton
                  target={{ kind: "doc", id: doc.id, title: doc.title, publicPath: policy.isPrivate ? undefined : `/d/${doc.slug}` }}
                />
              )}
              {library.ctx.isAdmin && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/admin/edit/${doc.id}`}>
                    <Pencil /> Sửa
                  </Link>
                </Button>
              )}
              <FavoriteButton slug={doc.slug} />
              <PrintButton title={doc.title} />
              <FontSizeButtons />
            </span>
          </div>
        </div>
        <ImageLightbox>
          <ReaderFont>
            <MarkdownView content={body} />
          </ReaderFont>
        </ImageLightbox>
        <DocPager prev={prev} next={next} />
      </article>
      <aside className="hidden w-60 shrink-0 xl:block print:hidden">
        <TocSidebar headings={headings} />
      </aside>
      <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-fab flex flex-col items-end gap-2 xl:hidden print:hidden">
        <BackToTop />
        <TocButton headings={headings} />
      </div>
    </div>
  );
}
