import type { Metadata } from "next";
import { DocsPage } from "@/components/admin/DocsPage";
import { requireAdminPage } from "@/lib/auth";

export const metadata: Metadata = { title: "Tài liệu" };

type Props = { searchParams: Promise<{ folder?: string }> };

export default async function AdminDocsPage({ searchParams }: Props) {
  await requireAdminPage();
  const { folder } = await searchParams;
  return <DocsPage initialFolder={folder || null} />;
}
