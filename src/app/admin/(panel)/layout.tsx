import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { isAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Quản lý", robots: { index: false } };

/**
 * `proxy.ts` only checks that the cookie exists; this is where the token is
 * actually validated (an expired or revoked one lands back on the login page).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  return (
    <div className="min-h-dvh bg-muted/30 lg:flex">
      <AdminSidebar />
      <main className="mx-auto w-full min-w-0 max-w-(--breakpoint-2xl) flex-1 px-3 py-5 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
