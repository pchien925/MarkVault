import { FileText, Folder, Link2, Plus, Search, Tags, type LucideIcon } from "lucide-react";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that also highlight this item. */
  match?: string[];
}

/** Sidebar entries — a new admin area is one line here plus its route folder. */
export const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin/docs", label: "Tài liệu", icon: FileText, match: ["/admin/edit"] },
  { href: "/admin/folders", label: "Thư mục", icon: Folder },
  { href: "/admin/tags", label: "Tag", icon: Tags },
  { href: "/admin/shares", label: "Chia sẻ", icon: Link2 },
  { href: "/admin/seo", label: "SEO", icon: Search },
  { href: "/admin/new", label: "Viết mới", icon: Plus },
];

export function isNavActive(item: AdminNavItem, pathname: string) {
  return [item.href, ...(item.match ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
