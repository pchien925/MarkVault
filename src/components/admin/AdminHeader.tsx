"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpenText, LogOut, Plus } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";

export function AdminHeader() {
  const router = useRouter();
  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:px-6">
        <Link href="/admin" className="flex items-center gap-2 font-semibold">
          <BookOpenText className="size-5 text-primary" />
          <span>Quản lý</span>
        </Link>
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" asChild>
            <Link href="/admin/new">
              <Plus /> <span className="hidden sm:inline">Viết mới</span>
            </Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">Trang đọc</Link>
          </Button>
          <ThemeToggle />
          <Button variant="ghost" size="icon" onClick={logout} aria-label="Đăng xuất" title="Đăng xuất">
            <LogOut />
          </Button>
        </div>
      </div>
    </header>
  );
}
