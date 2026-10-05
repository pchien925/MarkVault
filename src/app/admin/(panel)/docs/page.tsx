import type { Metadata } from "next";
import { DocsPage } from "@/components/admin/DocsPage";

export const metadata: Metadata = { title: "Tài liệu" };

type Props = { searchParams: Promise<{ folder?: string }> };

export default async function AdminDocsPage({ searchParams }: Props) {
  const { folder } = await searchParams;
  return <DocsPage initialFolder={folder || null} />;
}
