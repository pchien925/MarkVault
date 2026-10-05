import type { Metadata } from "next";
import { FoldersManager } from "@/components/admin/FoldersManager";

export const metadata: Metadata = { title: "Thư mục" };

export default function AdminFoldersPage() {
  return <FoldersManager />;
}
