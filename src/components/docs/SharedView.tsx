import type { Metadata } from "next";
import Link from "next/link";
import { Link2Off } from "lucide-react";
import { Breadcrumbs } from "@/components/docs/Breadcrumbs";
import { DocList, formatDate } from "@/components/docs/DocList";
import { DocPager } from "@/components/docs/DocPager";
import { FolderGrid } from "@/components/docs/FolderGrid";
import { ShareViewBeacon } from "@/components/docs/ShareViewBeacon";
import { extractHeadings } from "@/components/markdown/headings";
import { ImageLightbox } from "@/components/markdown/ImageLightbox";
import { MarkdownView } from "@/components/markdown/MarkdownView";
import { BackToTop, FontSizeButtons, PrintButton, ReaderFont, ReadingProgress } from "@/components/markdown/ReaderControls";
import { TocButton, TocSidebar } from "@/components/markdown/Toc";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { apiErrorMessage } from "@/lib/apiError";
import { formatRelative, readingMinutes } from "@/lib/reading";
import { readDocContent } from "@/services/docs/docs.store";
import { prevNext, siblings } from "@/services/docs/order";
import { parseMarkdown } from "@/services/docs/parse";
import type { DocRecord } from "@/services/docs/types";
import type { FolderRecord, FolderView } from "@/services/folders/types";
import type { ShareRecord } from "@/services/shares/types";
import { scopeChain, type ShareScope } from "@/services/shares/visit";

/**
 * The pages a share link opens, under `/s/<token>`. Outside the `(reader)`
 * group on purpose: no sidebar or search, and every link here stays inside
 * the share — nothing leads to the rest of the site's private content.
 */

export const shareBase = (token: string) => `/s/${encodeURIComponent(token)}`;

export function shareMetadata(title: string | null): Metadata {
  return {
    title: title ?? "Link không còn hiệu lực",
    robots: { index: false, follow: false },
    // The token is in the URL: never hand it to the sites this doc links to.
    referrer: "no-referrer",
  };
}

function ShareHeader({ share }: { share?: ShareRecord }) {
  return (
    <header className="sticky top-0 z-header print:hidden border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-2 px-3 sm:px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Logo />
          <span className="hidden sm:inline">MarkVault</span>
        </Link>
        {share && (
          <span className="ml-2 min-w-0 truncate text-xs text-muted-foreground">
            Link chia sẻ · hết hạn{" "}
            <time dateTime={share.expiresAt} title={formatDate(share.expiresAt)}>
              {formatRelative(share.expiresAt)}
            </time>
          </span>
        )}
        <ThemeToggle className="ml-auto" />
      </div>
    </header>
  );
}

export function ShareUnavailable() {
  return (
    <div className="min-h-dvh">
      <ShareHeader />
      <div className="mx-auto mt-16 max-w-sm rounded-xl border bg-card p-6 text-center">
        <Link2Off className="mx-auto size-8 text-muted-foreground" />
        <p className="mt-3 font-medium">{apiErrorMessage("shares.unavailable")}</p>
        <p className="mt-1 text-sm text-muted-foreground">Hãy xin người gửi một link mới.</p>
      </div>
    </div>
  );
}

type Crumb = { label: string; href?: string };

/** Breadcrumbs root → `folderId` inside a folder link; the last one links too when `linkLast`. */
function folderCrumbs(token: string, scope: ShareScope, folderId: string, linkLast: boolean): Crumb[] {
  const chain = scopeChain(scope, folderId);
  return chain.map((f, i) => ({
    label: f.name,
    href: i === chain.length - 1 && !linkLast ? undefined : folderHref(token, chain.slice(1, i + 1)),
  }));
}

const folderHref = (token: string, below: FolderRecord[]) =>
  below.length === 0 ? shareBase(token) : `${shareBase(token)}/f/${below.map((f) => f.slug).join("/")}`;

/** One doc, read through a link: the whole link (doc link) or one doc of a folder link. */
export async function SharedDoc({ token, share, scope, doc }: { token: string; share: ShareRecord; scope: ShareScope; doc: DocRecord }) {
  const { body } = parseMarkdown(await readDocContent(doc.id));
  const headings = extractHeadings(body);
  const hasOwnTitle = /^\s{0,3}#\s+\S/m.test(body);
  const inFolder = scope.kind === "folder" && doc.folderId !== null;
  const { prev, next } = inFolder ? prevNext(scope.docs, doc) : {};

  return (
    <div className="min-h-dvh">
      <ShareViewBeacon token={token} />
      <ShareHeader share={share} />
      <div className="mx-auto flex max-w-[90rem] gap-10 px-4 py-6 sm:px-6 lg:px-10 print:block print:p-0">
        <ReadingProgress />
        <article className="mx-auto w-full min-w-0 max-w-3xl print:max-w-none">
          <div className="mb-6 space-y-3 border-b pb-4">
            {inFolder && (
              <Breadcrumbs home={shareBase(token)} items={[...folderCrumbs(token, scope, doc.folderId!, true), { label: doc.title }]} />
            )}
            {!hasOwnTitle && <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{doc.title}</h1>}
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>
                ~{readingMinutes(body)} phút đọc · cập nhật{" "}
                <time dateTime={doc.updatedAt} title={formatDate(doc.updatedAt)}>
                  <span className="print:hidden">{formatRelative(doc.updatedAt)}</span>
                  <span className="hidden print:inline">{formatDate(doc.updatedAt)}</span>
                </time>
              </span>
              <span className="ml-auto flex items-center gap-2 print:hidden">
                <PrintButton title={doc.title} />
                <FontSizeButtons />
              </span>
            </div>
          </div>
          <ImageLightbox>
            <ReaderFont>
              <MarkdownView content={body} mediaBase={`/api/shares/media/${encodeURIComponent(token)}/`} />
            </ReaderFont>
          </ImageLightbox>
          <DocPager prev={prev} next={next} basePath={`${shareBase(token)}/d`} />
        </article>
        <aside className="hidden w-60 shrink-0 xl:block print:hidden">
          <TocSidebar headings={headings} />
        </aside>
        <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-fab flex flex-col items-end gap-2 xl:hidden print:hidden">
          <BackToTop />
          <TocButton headings={headings} />
        </div>
      </div>
    </div>
  );
}

/** One folder of a folder link: its subfolders and docs, every link kept inside the share. */
export function SharedFolder({
  token,
  share,
  scope,
  folder,
}: {
  token: string;
  share: ShareRecord;
  scope: Extract<ShareScope, { kind: "folder" }>;
  folder: FolderRecord;
}) {
  const counts: Record<string, number> = {};
  for (const d of scope.docs) if (d.folderId) counts[d.folderId] = (counts[d.folderId] ?? 0) + 1;
  // Paths are below the link's root, and nothing in it is locked to this visitor.
  const subfolders: FolderView[] = scope.folders
    .filter((f) => f.parentId === folder.id)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((f) => ({
      id: f.id,
      name: f.name,
      slug: f.slug,
      parentId: f.parentId,
      access: f.access,
      hasPassword: false,
      path: scopeChain(scope, f.id)
        .slice(1)
        .map((c) => c.slug)
        .join("/"),
      isPrivate: false,
      locked: false,
    }));

  return (
    <div className="min-h-dvh">
      <ShareViewBeacon token={token} />
      <ShareHeader share={share} />
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:px-10">
        <div className="space-y-3">
          <Breadcrumbs home={shareBase(token)} items={folderCrumbs(token, scope, folder.id, false)} />
          <h1 className="text-2xl font-bold">{folder.name}</h1>
        </div>
        {subfolders.length > 0 && <FolderGrid folders={subfolders} counts={counts} basePath={`${shareBase(token)}/f`} />}
        <DocList docs={siblings(scope.docs, folder.id)} basePath={`${shareBase(token)}/d`} empty="Thư mục này chưa có tài liệu." />
      </div>
    </div>
  );
}
