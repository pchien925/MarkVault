"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, ChevronsLeft, ChevronsRight, LogOut, Menu } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTitle, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { api } from "@/lib/http";
import { cn } from "@/lib/cn";
import { useHydrated } from "@/lib/use-hydrated";
import { useUiStore } from "@/stores/ui.store";
import { ADMIN_NAV, isNavActive } from "./nav";

function Brand() {
  return (
    <>
      <Logo />
      <span>Quản lý</span>
    </>
  );
}

function NavBody({
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  /** Desktop only: renders the collapse/expand row below the nav items. */
  onToggleCollapse?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/");
    router.refresh();
  }

  const row = cn(
    "flex w-full items-center gap-2 rounded-md py-1.5 hover:bg-muted",
    collapsed ? "justify-center px-0" : "px-2",
  );
  /** Collapsed rows show only the icon, so the label moves into the tooltip. */
  const tip = (label: string) => (collapsed ? { title: label, "aria-label": label } : {});

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-3 text-sm">
      <nav aria-label="Quản lý">
        <ul className="space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const active = isNavActive(item, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  {...tip(item.label)}
                  className={cn(row, active && "bg-accent font-medium text-accent-foreground hover:bg-accent")}
                >
                  <item.icon className="size-4 shrink-0 text-muted-foreground" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={!collapsed}
            {...tip("Mở rộng menu")}
            className={cn(row, "mt-0.5")}
          >
            {collapsed ? (
              <ChevronsRight className="size-4 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronsLeft className="size-4 shrink-0 text-muted-foreground" />
            )}
            {!collapsed && <span className="truncate">Thu gọn</span>}
          </button>
        )}
      </nav>

      <div className="mt-auto space-y-0.5 border-t pt-3">
        <Link href="/" onClick={onNavigate} {...tip("Trang đọc")} className={row}>
          <BookOpen className="size-4 shrink-0 text-muted-foreground" />
          {!collapsed && <span className="truncate">Trang đọc</span>}
        </Link>
        <ThemeToggle showLabel={!collapsed} className={row} />
        <button type="button" onClick={logout} {...tip("Đăng xuất")} className={row}>
          <LogOut className="size-4 shrink-0 text-muted-foreground" />
          {!collapsed && <span className="truncate">Đăng xuất</span>}
        </button>
      </div>
    </div>
  );
}

/** Fixed column on desktop (collapsible to icons); a top bar with a slide-in sheet on smaller screens. */
export function AdminSidebar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const hydrated = useHydrated();
  const stored = useUiStore((s) => s.adminNavCollapsed);
  const setCollapsed = useUiStore((s) => s.setAdminNavCollapsed);
  // Expanded until the persisted value is readable, so it matches the server HTML.
  const collapsed = hydrated && stored;

  return (
    <>
      <header className="sticky top-0 z-header flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur lg:hidden">
        <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Mở menu quản lý">
              <Menu />
            </Button>
          </DialogTrigger>
          <SheetContent>
            <DialogTitle className="flex h-14 items-center gap-2 border-b px-4 text-base">
              <Brand />
            </DialogTitle>
            <NavBody onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Dialog>
        <Link href="/admin/docs" className="flex items-center gap-2 font-semibold">
          <Brand />
        </Link>
      </header>

      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-background transition-[width] duration-200 lg:flex",
          collapsed ? "w-14" : "w-56",
        )}
      >
        <div className={cn("flex h-14 shrink-0 items-center border-b", collapsed ? "justify-center" : "pl-5")}>
          <Link
            href="/admin/docs"
            className="flex items-center gap-2 font-semibold whitespace-nowrap"
            {...(collapsed ? { title: "Quản lý", "aria-label": "Quản lý" } : {})}
          >
            {collapsed ? <Logo /> : <Brand />}
          </Link>
        </div>
        <NavBody collapsed={collapsed} onToggleCollapse={() => setCollapsed(!collapsed)} />
      </aside>
    </>
  );
}
