"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Clock, FileText, Folder, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useHydrated } from "@/lib/use-hydrated";
import { useReaderStore } from "@/stores/reader.store";

/** Records the open doc in the reader's "Gần đây" list. */
export function TrackVisit({ slug }: { slug: string }) {
  const visit = useReaderStore((s) => s.visit);
  useEffect(() => visit(slug), [slug, visit]);
  return null;
}

export function FavoriteButton({ slug }: { slug: string }) {
  const hydrated = useHydrated();
  const active = useReaderStore((s) => s.favorites.includes(slug)) && hydrated;
  const toggle = useReaderStore((s) => s.toggleFavorite);
  const label = active ? "Bỏ khỏi Yêu thích" : "Thêm vào Yêu thích";
  return (
    <Button
      variant="outline"
      size="iconSm"
      className="pointer-coarse:size-11"
      onClick={() => toggle(slug)}
      aria-label={label}
      aria-pressed={active}
      title={label}
    >
      <Star className={cn(active && "fill-amber-400 text-amber-500")} />
    </Button>
  );
}

export interface ShelfDoc {
  slug: string;
  title: string;
  folderName?: string;
}

/** Home-page "Yêu thích" and "Gần đây", resolved against the docs the visitor may read. */
export function ReaderShelves({ docs }: { docs: ShelfDoc[] }) {
  const hydrated = useHydrated();
  const recent = useReaderStore((s) => s.recent);
  const favorites = useReaderStore((s) => s.favorites);
  const toggleFavorite = useReaderStore((s) => s.toggleFavorite);
  const removeRecent = useReaderStore((s) => s.removeRecent);
  if (!hydrated) return null;

  const bySlug = new Map(docs.map((d) => [d.slug, d]));
  const resolve = (slugs: string[]) => slugs.flatMap((s) => bySlug.get(s) ?? []);
  const fav = resolve(favorites);
  const rec = resolve(recent);
  if (fav.length === 0 && rec.length === 0) return null;

  return (
    <>
      {fav.length > 0 && (
        <Shelf title="Yêu thích" icon={Star} docs={fav} removeLabel="Bỏ khỏi Yêu thích" onRemove={toggleFavorite} />
      )}
      {rec.length > 0 && (
        <Shelf title="Gần đây" icon={Clock} docs={rec} removeLabel="Xoá khỏi Gần đây" onRemove={removeRecent} />
      )}
    </>
  );
}

function Shelf({
  title,
  icon: Icon,
  docs,
  removeLabel,
  onRemove,
}: {
  title: string;
  icon: typeof Star;
  docs: ShelfDoc[];
  removeLabel: string;
  onRemove: (slug: string) => void;
}) {
  return (
    <section className="space-y-3">
      <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="size-4" /> {title}
      </h2>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {docs.map((doc) => (
          <li key={doc.slug} className="flex items-center">
            <Link
              href={`/d/${doc.slug}`}
              className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/60 active:bg-muted"
            >
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">{doc.title}</span>
              {doc.folderName && (
                <span className="ml-auto hidden shrink-0 items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
                  <Folder className="size-3" />
                  {doc.folderName}
                </span>
              )}
            </Link>
            <Button
              variant="ghost"
              size="iconSm"
              className="mr-2 shrink-0 text-muted-foreground pointer-coarse:size-11"
              onClick={() => onRemove(doc.slug)}
              aria-label={`${removeLabel}: ${doc.title}`}
              title={removeLabel}
            >
              <X />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
