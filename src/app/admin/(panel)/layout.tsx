import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { DemoBanner } from "@/components/demo/DemoBanner";
import { isAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Quản lý", robots: { index: false } };

/**
 * `proxy.ts` only checks that the cookie exists. This check sends a full page
 * load with an expired or revoked token back to the login page, but it does
 * not protect the pages: a layout does not stop them rendering into the RSC
 * payload. Every page calls `requireAdminPage()` itself.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  return (
    <div className="min-h-dvh bg-muted/30 lg:flex">
      <AdminSidebar />
      <div className="min-w-0 flex-1">
        {/* Beside the sidebar, not above it: the sidebar is a full screen tall. */}
        <DemoBanner isAdmin />
        <main className="mx-auto w-full max-w-(--breakpoint-2xl) px-3 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
