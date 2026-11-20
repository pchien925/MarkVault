import type { Metadata } from "next";
import { FoldersManager } from "@/components/admin/FoldersManager";
import { requireAdminPage } from "@/lib/auth";

export const metadata: Metadata = { title: "Thư mục" };

export default async function AdminFoldersPage() {
  await requireAdminPage();
  return <FoldersManager />;
}
