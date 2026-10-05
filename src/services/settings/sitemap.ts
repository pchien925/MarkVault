import type { MetadataRoute } from "next";
import { createAccessChecker } from "../access";
import type { DocRecord } from "../docs/types";
import { folderChain } from "../folders/folders.store";
import type { FolderRecord } from "../folders/types";

/**
 * Every page a stranger can read. Built for an anonymous visitor on purpose,
 * never from the request's cookies: an admin opening /sitemap.xml must not
 * publish the private folders they happen to be able to see.
 */
export function sitemapEntries(siteUrl: string, folders: FolderRecord[], docs: DocRecord[]): MetadataRoute.Sitemap {
  const access = createAccessChecker(folders, { isAdmin: false, grants: [] });
  const isPublic = (folderId: string | null) => !access.policyOf(folderId).isPrivate;

  const folderEntries = folders.filter((f) => isPublic(f.id)).map((f) => ({
    url: `${siteUrl}/f/${folderChain(folders, f.id)
      .map((c) => encodeURIComponent(c.slug))
      .join("/")}`,
    lastModified: f.updatedAt,
  }));
  const docEntries = docs.filter((d) => isPublic(d.folderId)).map((d) => ({
    url: `${siteUrl}/d/${encodeURIComponent(d.slug)}`,
    lastModified: d.updatedAt,
  }));
  return [{ url: siteUrl }, ...folderEntries, ...docEntries];
}
