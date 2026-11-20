import type { MetadataRoute } from "next";
import { env } from "@/config/env";
import { getSeoSettings } from "@/services/settings/seo.store";

/** The admin can switch indexing off at runtime, so never serve a build-time copy. */
export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const seo = await getSeoSettings();
  if (!seo.allowIndexing) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      // Images stay crawlable so link previews and image search can use them.
      allow: ["/", "/api/media/"],
      disallow: ["/admin", "/api/", "/s/"],
    },
    sitemap: seo.sitemapEnabled ? `${env.SITE_URL}/sitemap.xml` : undefined,
  };
}
