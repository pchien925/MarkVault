import type { Metadata } from "next";
import { TagsManager } from "@/components/admin/TagsManager";

export const metadata: Metadata = { title: "Tag" };

export default function AdminTagsPage() {
  return <TagsManager />;
}
