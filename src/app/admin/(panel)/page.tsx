import { AdminDashboard } from "@/components/admin/AdminDashboard";

type Props = { searchParams: Promise<{ folder?: string }> };

export default async function AdminPage({ searchParams }: Props) {
  const { folder } = await searchParams;
  return <AdminDashboard initialFolder={folder || null} />;
}
