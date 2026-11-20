import type { Metadata } from "next";
import { SharesManager } from "@/components/admin/SharesManager";
import { requireAdminPage } from "@/lib/auth";

export const metadata: Metadata = { title: "Chia sẻ" };

export default async function AdminSharesPage() {
  await requireAdminPage();
  return <SharesManager />;
}
