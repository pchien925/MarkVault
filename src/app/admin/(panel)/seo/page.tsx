import type { Metadata } from "next";
import { SeoSettingsForm } from "@/components/admin/SeoSettingsForm";
import { env } from "@/config/env";
import { requireAdminPage } from "@/lib/auth";

export const metadata: Metadata = { title: "SEO" };

export default async function AdminSeoPage() {
  await requireAdminPage();
  return <SeoSettingsForm siteUrl={env.SITE_URL} />;
}
