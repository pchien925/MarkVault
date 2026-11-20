import type { Metadata } from "next";
import { TagsManager } from "@/components/admin/TagsManager";
import { requireAdminPage } from "@/lib/auth";

export const metadata: Metadata = { title: "Tag" };

export default async function AdminTagsPage() {
  await requireAdminPage();
  return <TagsManager />;
}
