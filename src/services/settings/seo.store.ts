import "server-only";
import { cache } from "react";
import { env } from "@/config/env";
import { dataPath } from "@/lib/data-dir";
import { readJson, serialised, writeJson } from "@/lib/json-store";
import { listDocs, mediaUsedBy } from "../docs/docs.store";
import { deleteMediaFiles, referencedMedia, saveMedia } from "../media/media.store";
import type { SeoSettingsInput } from "./seo.schema";

export interface SeoSettings extends SeoSettingsInput {
  /** `/api/media/<name>` of the share image, or none. */
  ogImage: string | null;
  updatedAt: string | null;
}

/** What the site shows before an admin has saved anything. */
export const SEO_DEFAULTS: SeoSettings = {
  siteName: "MarkVault",
  titleTemplate: "%s · MarkVault",
  description: "Tải lên và đọc tài liệu Markdown trên mọi thiết bị.",
  keywords: [],
  ogImage: null,
  twitterHandle: "",
  allowIndexing: true,
  sitemapEnabled: true,
  updatedAt: null,
};

const seoFile = () => dataPath("seo.json");

/** Saved values over the defaults, so a field added later still has one. */
async function readSeoSettings(): Promise<SeoSettings> {
  const settings = { ...SEO_DEFAULTS, ...(await readJson<Partial<SeoSettings>>(seoFile(), {})) };
  // Strangers write the demo's content: keep it out of search engines.
  return env.DEMO_MODE ? { ...settings, allowIndexing: false } : settings;
}

/** Once per request: the root layout, metadata and robots/sitemap share it. */
export const getSeoSettings = cache(readSeoSettings);

function mutate(change: (settings: SeoSettings) => void): Promise<SeoSettings> {
  return serialised(seoFile(), async () => {
    const settings = await readSeoSettings();
    change(settings);
    settings.updatedAt = new Date().toISOString();
    await writeJson(seoFile(), settings);
    return settings;
  });
}

export function updateSeoSettings(input: SeoSettingsInput): Promise<SeoSettings> {
  return mutate((settings) => Object.assign(settings, input));
}

/**
 * Deletes a replaced or removed share image from disk and `media.json` —
 * unless a doc also shows it, which would otherwise break.
 */
async function dropImage(url: string | null): Promise<void> {
  const names = url ? referencedMedia(url) : [];
  if (names.length === 0) return;
  const used = await mediaUsedBy(await listDocs());
  await deleteMediaFiles(names.filter((n) => !used.has(n)));
}

/** Stores `file` as the share image, replacing (and deleting) the previous one. */
export async function setOgImage(file: File): Promise<SeoSettings> {
  // At the root, which is public: link previews fetch it without a session.
  const media = await saveMedia(file, null);
  let previous: string | null = null;
  const settings = await mutate((s) => {
    previous = s.ogImage;
    s.ogImage = `/api/media/${media.name}`;
  });
  await dropImage(previous);
  return settings;
}

export async function removeOgImage(): Promise<SeoSettings> {
  let previous: string | null = null;
  const settings = await mutate((s) => {
    previous = s.ogImage;
    s.ogImage = null;
  });
  await dropImage(previous);
  return settings;
}
