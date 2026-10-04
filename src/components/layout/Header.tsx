"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { BookOpenText, Menu, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTitle, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { SearchCommand } from "./SearchCommand";
import { SidebarNav, type SidebarData } from "./SidebarNav";
import { ThemeToggle } from "./ThemeToggle";

export function Header({ sidebar, isAdmin }: { sidebar: SidebarData; isAdmin: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-2 px-3 sm:px-4">
        <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Mở danh mục">
              <Menu />
            </Button>
          </DialogTrigger>
          <SheetContent>
            <DialogTitle className="flex h-14 items-center gap-2 border-b px-4 text-base">
              <BookOpenText className="size-5 text-primary" /> Markdown Reader
            </DialogTitle>
            <div className="flex-1 overflow-y-auto">
              <Suspense>
                <SidebarNav data={sidebar} onNavigate={() => setMenuOpen(false)} />
              </Suspense>
            </div>
          </SheetContent>
        </Dialog>

        <Link href="/" className="flex items-center gap-2 font-semibold">
          <BookOpenText className="size-5 text-primary" />
          <span className="hidden sm:inline">Markdown Reader</span>
        </Link>

        <div className="ml-auto flex items-center gap-1">
          <SearchCommand />
          <ThemeToggle />
          <Button variant="ghost" size="icon" asChild>
            <Link href="/admin" aria-label={isAdmin ? "Quản lý" : "Đăng nhập quản trị"} title={isAdmin ? "Quản lý" : "Đăng nhập quản trị"}>
              <Settings />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
