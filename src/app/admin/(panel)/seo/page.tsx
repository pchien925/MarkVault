import type { Metadata } from "next";
import { SeoSettingsForm } from "@/components/admin/SeoSettingsForm";
import { env } from "@/config/env";

export const metadata: Metadata = { title: "SEO" };

export default function AdminSeoPage() {
  return <SeoSettingsForm siteUrl={env.SITE_URL} />;
}
