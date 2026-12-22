// @vitest-environment node
import { promises as fs } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { env, parseEnv } from "@/config/env";
import { dataPath } from "@/lib/data-dir";
import { DEMO_LIMITS } from "@/lib/demo";
import { writeJson } from "@/lib/json-store";
import { createDoc, readDocContent, updateDoc } from "@/services/docs/docs.store";
import { createFolder } from "@/services/folders/folders.store";
import { listMedia, saveMedia, type MediaRecord } from "@/services/media/media.store";
import { getSeoSettings } from "@/services/settings/seo.store";
import { listTagViews } from "@/services/tags/tags.service";
import { createTag, listTags } from "@/services/tags/tags.store";
import { resetDataDir } from "../helpers";

beforeEach(async () => {
  await resetDataDir();
  env.DEMO_MODE = true;
});
afterEach(() => {
  env.DEMO_MODE = false;
});

describe("DEMO_MODE", () => {
  it("is off unless set to true", () => {
    const base = { ADMIN_PASSWORD: "long-enough" };
    expect(parseEnv(base).DEMO_MODE).toBe(false);
    expect(parseEnv({ ...base, DEMO_MODE: "false" }).DEMO_MODE).toBe(false);
    expect(parseEnv({ ...base, DEMO_MODE: "true" }).DEMO_MODE).toBe(true);
  });

  it("keeps search engines out", async () => {
    expect((await getSeoSettings()).allowIndexing).toBe(false);
  });
});

describe("demo limits", () => {
  it("caps folders in the demo only", async () => {
    const add = (i: number) => createFolder({ name: `Thư mục ${i}`, parentId: null, access: "public" });
    for (let i = 0; i < DEMO_LIMITS.folders; i++) await add(i);
    await expect(add(999)).rejects.toMatchObject({ code: "demo.limit", status: 409 });
    env.DEMO_MODE = false;
    await expect(add(999)).resolves.toBeTruthy();
  });

  it("caps the total size of docs, on create and on edit", async () => {
    const half = "x".repeat(DEMO_LIMITS.docBytes / 2);
    const first = await createDoc({ content: half, folderId: null });
    await createDoc({ content: half, folderId: null });
    await expect(createDoc({ content: "x", folderId: null })).rejects.toMatchObject({ code: "demo.limit" });
    await expect(updateDoc(first.id, { content: half + "x" })).rejects.toMatchObject({ code: "demo.limit" });
    expect(await readDocContent(first.id)).toHaveLength(half.length);
  });

  describe("tags", () => {
    const seedTags = (count: number) =>
      writeJson(
        dataPath("tags.json"),
        Array.from({ length: count }, (_, i) => ({ name: `tag-${i}`, createdAt: "2026-01-01T00:00:00.000Z" })),
      );

    it("stops registering a doc's new tags at the cap, without failing the save", async () => {
      await seedTags(DEMO_LIMITS.tags - 1);
      const doc = await createDoc({ content: "# A", folderId: null, tags: ["new-a", "new-b", "new-c"] });
      expect(doc.tags).toEqual(["new-a", "new-b", "new-c"]);
      const names = (await listTags()).map((t) => t.name);
      expect(names).toHaveLength(DEMO_LIMITS.tags);
      expect(names).toContain("new-a");
      await expect(createTag("another")).rejects.toMatchObject({ code: "demo.limit" });
    });

    it("leaves a full registry untouched on reads", async () => {
      await seedTags(DEMO_LIMITS.tags);
      await createDoc({ content: "# A", folderId: null, tags: ["tag-0", "unregistered"] });
      const file = dataPath("tags.json");
      const past = new Date("2026-01-01T00:00:00.000Z");
      await fs.utimes(file, past, past);

      for (const views of await Promise.all([listTagViews(), listTagViews(), listTagViews()])) {
        expect(views).toHaveLength(DEMO_LIMITS.tags);
        expect(views.find((t) => t.name === "tag-0")?.count).toBe(1);
      }
      expect((await fs.stat(file)).mtime).toEqual(past);
    });

    it("registers past the cap on a normal site", async () => {
      env.DEMO_MODE = false;
      await seedTags(DEMO_LIMITS.tags);
      await createDoc({ content: "# A", folderId: null, tags: ["new-a", "new-b"] });
      expect(await listTags()).toHaveLength(DEMO_LIMITS.tags + 2);
    });
  });

  describe("media", () => {
    const seedMedia = (count: number, size: number) =>
      writeJson(
        dataPath("media.json"),
        Array.from({ length: count }, (_, i): MediaRecord => ({
          name: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}.png`,
          originalName: "seed.png",
          folderId: null,
          size,
          createdAt: "2026-01-01T00:00:00.000Z",
        })),
      );

    /** Uploads `count` 4-byte images at once; checks that only `room` got in and only they are on disk. */
    async function expectRoomFor(room: number, count: number) {
      const before = (await listMedia()).length;
      const results = await Promise.allSettled(
        Array.from({ length: count }, (_, i) => saveMedia(new File([new Uint8Array(4)], `${i}.png`), null)),
      );
      const saved = results.flatMap((r) => (r.status === "fulfilled" ? [r.value.name] : []));
      const reasons = results.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
      expect(saved).toHaveLength(room);
      for (const reason of reasons) expect(reason).toMatchObject({ code: "demo.limit", status: 409 });
      expect(await listMedia()).toHaveLength(before + room);
      expect((await fs.readdir(dataPath("media"))).sort()).toEqual(saved.sort());
    }

    it("never exceeds the image count under concurrent uploads", async () => {
      await seedMedia(DEMO_LIMITS.media - 3, 1);
      await expectRoomFor(3, 8);
    });

    it("never exceeds the total size under concurrent uploads", async () => {
      await seedMedia(1, DEMO_LIMITS.mediaBytes - 10);
      await expectRoomFor(2, 6);
    });
  });
});
