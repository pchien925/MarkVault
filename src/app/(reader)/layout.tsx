import { Suspense } from "react";
import { DemoBanner } from "@/components/demo/DemoBanner";
import { Header } from "@/components/layout/Header";
import { SidebarNav, type SidebarData } from "@/components/layout/SidebarNav";
import { loadLibrary } from "@/services/library";

/**
 * Shell for every reading page. It reads the visitor's cookies (to know which
 * private folders they unlocked), so these pages render per request.
 */
export default async function ReaderLayout({ children }: { children: React.ReactNode }) {
  const { folderViews, readableDocs, tags, ctx } = await loadLibrary();
  const counts: Record<string, number> = {};
  for (const d of readableDocs) counts[d.folderId ?? "root"] = (counts[d.folderId ?? "root"] ?? 0) + 1;
  const sidebar: SidebarData = { folders: folderViews, tags, counts };

  return (
    <div className="min-h-dvh">
      <DemoBanner isAdmin={ctx.isAdmin} />
      <Header sidebar={sidebar} isAdmin={ctx.isAdmin} />
      <div className="mx-auto flex max-w-[90rem]">
        <aside className="sticky top-14 hidden print:hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 overflow-y-auto border-r lg:block">
          <Suspense>
            <SidebarNav data={sidebar} />
          </Suspense>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
