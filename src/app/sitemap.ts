import type { MetadataRoute } from "next";
import { env } from "@/config/env";
import { listDocs } from "@/services/docs/docs.store";
import { listFolders } from "@/services/folders/folders.store";
import { sitemapEntries } from "@/services/settings/sitemap";
import { getSeoSettings } from "@/services/settings/seo.store";

/** Docs and SEO settings change at runtime, so never serve a build-time copy. */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const seo = await getSeoSettings();
  if (!seo.allowIndexing || !seo.sitemapEnabled) return [];
  const [folders, docs] = await Promise.all([listFolders(), listDocs()]);
  return sitemapEntries(env.SITE_URL, folders, docs);
}
