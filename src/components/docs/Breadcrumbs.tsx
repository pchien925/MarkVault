import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";

/** `home` is where the leading icon points: the site root, or a share link's own root. */
export function Breadcrumbs({ items, home = "/" }: { items: { label: string; href?: string }[]; home?: string }) {
  return (
    <nav aria-label="Đường dẫn" className="flex min-w-0 flex-wrap items-center gap-1 text-sm text-muted-foreground">
      <Link href={home} className="inline-flex items-center hover:text-foreground" aria-label="Trang chủ">
        <Home className="size-4" />
      </Link>
      {items.map((item, i) => (
        <span key={i} className="inline-flex min-w-0 items-center gap-1">
          <ChevronRight className="size-3.5 shrink-0" />
          {item.href ? (
            <Link href={item.href} className="truncate hover:text-foreground">
              {item.label}
            </Link>
          ) : (
            <span className="truncate text-foreground">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
