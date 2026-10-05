"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpenText, BookOpen, LogOut, Menu } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTitle, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { api } from "@/lib/http";
import { cn } from "@/lib/cn";
import { ADMIN_NAV, isNavActive } from "./nav";

function Brand() {
  return (
    <>
      <BookOpenText className="size-5 text-primary" />
      <span>Quản lý</span>
    </>
  );
}

function NavBody({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-3 text-sm">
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
                  className={cn(
                    "flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted",
                    active && "bg-accent font-medium text-accent-foreground hover:bg-accent",
                  )}
                >
                  <item.icon className="size-4 text-muted-foreground" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto space-y-0.5 border-t pt-3">
        <Link href="/" onClick={onNavigate} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted">
          <BookOpen className="size-4 text-muted-foreground" />
          Trang đọc
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button variant="ghost" size="icon" onClick={logout} aria-label="Đăng xuất" title="Đăng xuất">
            <LogOut />
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Fixed column on desktop; a top bar with a slide-in sheet on smaller screens. */
export function AdminSidebar() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur lg:hidden">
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

      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r bg-background lg:flex">
        <Link href="/admin/docs" className="flex h-14 shrink-0 items-center gap-2 border-b px-5 font-semibold">
          <Brand />
        </Link>
        <NavBody />
      </aside>
    </>
  );
}
