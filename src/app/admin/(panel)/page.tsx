import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";

type Props = { searchParams: Promise<{ folder?: string }> };

/** No overview yet — land on the docs list, keeping an old `?folder=` link working. */
export default async function AdminPage({ searchParams }: Props) {
  await requireAdminPage();
  const { folder } = await searchParams;
  redirect(folder ? `/admin/docs?folder=${encodeURIComponent(folder)}` : "/admin/docs");
}
