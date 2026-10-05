import { promises as fs } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { createDoc, listDocs } from "@/services/docs/docs.store";
import { createFolder, listFolders } from "@/services/folders/folders.store";
import { seoSettingsSchema } from "@/services/settings/seo.schema";
import { listMedia, mediaFile } from "@/services/media/media.store";
import {
  getSeoSettings,
  removeOgImage,
  SEO_DEFAULTS,
  setOgImage,
  updateSeoSettings,
} from "@/services/settings/seo.store";
import { sitemapEntries } from "@/services/settings/sitemap";
import { resetDataDir } from "../helpers";

beforeEach(resetDataDir);

const valid = {
  siteName: "Kho tài liệu",
  titleTemplate: "%s | Kho",
  description: "Mô tả",
  keywords: ["a", "b", "a"],
  twitterHandle: "@kho",
  allowIndexing: false,
  sitemapEnabled: true,
};

describe("seo settings", () => {
  it("falls back to the defaults, then keeps what was saved", async () => {
    expect(await getSeoSettings()).toEqual(SEO_DEFAULTS);
    const saved = await updateSeoSettings(seoSettingsSchema.parse(valid));
    expect(saved.keywords).toEqual(["a", "b"]);
    expect(saved.updatedAt).not.toBeNull();
    expect(await getSeoSettings()).toEqual(saved);
  });

  it("rejects a template without %s or a bad handle", () => {
    expect(seoSettingsSchema.safeParse({ ...valid, titleTemplate: "Kho" }).success).toBe(false);
    expect(seoSettingsSchema.safeParse({ ...valid, twitterHandle: "kho" }).success).toBe(false);
  });
});

describe("share image", () => {
  const png = (name: string) => new File([new Uint8Array([137, 80, 78, 71])], name, { type: "image/png" });
  const nameOf = (url: string | null) => url!.split("/").pop()!;
  const onDisk = (name: string) =>
    fs.stat(mediaFile(name)).then(
      () => true,
      () => false,
    );

  it("replacing or removing it deletes the old file and its media record", async () => {
    const first = nameOf((await setOgImage(png("a.png"))).ogImage);
    expect((await getSeoSettings()).ogImage).toBe(`/api/media/${first}`);
    expect(await onDisk(first)).toBe(true);

    const second = nameOf((await setOgImage(png("b.png"))).ogImage);
    expect(await onDisk(first)).toBe(false);
    expect((await listMedia()).map((m) => m.name)).toEqual([second]);

    expect((await removeOgImage()).ogImage).toBeNull();
    expect((await getSeoSettings()).ogImage).toBeNull();
    expect(await onDisk(second)).toBe(false);
    expect(await listMedia()).toEqual([]);
  });

  it("keeps the file when a doc also shows it", async () => {
    const url = (await setOgImage(png("a.png"))).ogImage!;
    await createDoc({ content: `# Ảnh\n\n![](${url})`, folderId: null });
    await removeOgImage();
    expect(await onDisk(nameOf(url))).toBe(true);
  });

  it("keeps the other settings when the form is saved", async () => {
    const url = (await setOgImage(png("a.png"))).ogImage;
    await updateSeoSettings(seoSettingsSchema.parse(valid));
    expect((await getSeoSettings()).ogImage).toBe(url);
  });
});

describe("sitemap", () => {
  it("lists only what a stranger can read", async () => {
    const open = await createFolder({ name: "Mở", parentId: null, access: "public" });
    const secret = await createFolder({ name: "Bí mật", parentId: null, access: "private", password: "pw" });
    const inside = await createFolder({ name: "Con", parentId: secret.id, access: "inherit" });
    await createDoc({ content: "# Công khai", folderId: open.id });
    await createDoc({ content: "# Riêng", folderId: inside.id });

    const urls = sitemapEntries("https://x.vn", await listFolders(), await listDocs()).map((e) => e.url);
    expect(urls).toContain("https://x.vn");
    expect(urls).toContain("https://x.vn/f/mo");
    expect(urls.some((u) => u.includes("/d/cong-khai"))).toBe(true);
    expect(urls.some((u) => u.includes("bi-mat") || u.includes("/d/rieng"))).toBe(false);
  });
});
