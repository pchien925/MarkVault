// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/config/env";
import { apiErrorMessage } from "@/lib/apiError";
import { dataPath } from "@/lib/data-dir";
import { DEMO_LIMITS } from "@/lib/demo";
import { writeFileAtomic, writeJson } from "@/lib/json-store";
import { createDoc, listDocs } from "@/services/docs/docs.store";
import type { DocRecord } from "@/services/docs/types";
import { listMedia, type MediaRecord } from "@/services/media/media.store";
import { resetDataDir } from "../helpers";

const cookies = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookies.has(name) ? { name, value: cookies.get(name)! } : undefined),
    set: (name: string, value: string) => void cookies.set(name, value),
    delete: (name: string) => void cookies.delete(name),
  }),
  headers: async () => new Headers(),
}));

const login = await import("@/app/api/auth/login/route");
const docs = await import("@/app/api/docs/route");
const media = await import("@/app/api/media/route");
const demo = await import("@/app/api/auth/demo/route");
const seo = await import("@/app/api/settings/seo/route");
const ogImage = await import("@/app/api/settings/seo/og-image/route");

const json = (body: unknown) =>
  new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function upload(...names: string[]) {
  const form = new FormData();
  for (const name of names) form.append("files", new File([`# ${name}`], name));
  return new Request("http://localhost/x", { method: "POST", body: form });
}

const seedDocs = (count: number) =>
  writeJson(
    dataPath("docs.json"),
    Array.from({ length: count }, (_, i): DocRecord => ({
      id: `seed-${i}`,
      slug: `seed-${i}`,
      title: `Seed ${i}`,
      folderId: null,
      tags: [],
      size: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    })),
  );

beforeEach(async () => {
  await resetDataDir();
  cookies.clear();
  expect((await login.POST(json({ password: env.ADMIN_PASSWORD }))).status).toBe(200);
  env.DEMO_MODE = true;
});
afterEach(() => {
  env.DEMO_MODE = false;
  vi.restoreAllMocks();
});

describe("uploading docs to a demo that fills up", () => {
  it("keeps the files that fit and reports the rest by name", async () => {
    await seedDocs(DEMO_LIMITS.docs - 1);
    const res = await docs.POST(upload("a.md", "b.md", "c.md"));
    expect(res.status).toBe(201);
    const { data } = (await res.json()) as { data: { created: DocRecord[]; errors: unknown[] } };
    expect(data.created.map((d) => d.title)).toEqual(["a.md"]);
    const message = apiErrorMessage("demo.limit");
    expect(data.errors).toEqual([
      { name: "b.md", message },
      { name: "c.md", message },
    ]);
    expect(await listDocs()).toHaveLength(DEMO_LIMITS.docs);
  });

  it("still fails the request on an unexpected error", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    // A file where the docs folder should be makes the write itself fail.
    await writeFileAtomic(dataPath("docs"), "");
    expect((await docs.POST(upload("a.md"))).status).toBe(500);
    expect(logged).toHaveBeenCalledOnce();
  });
});

it("locks SEO changes in the demo", async () => {
  const locked = [await seo.PUT(json({})), await ogImage.POST(json({})), await ogImage.DELETE()];
  for (const res of locked) {
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "demo.disabled" });
  }
  expect((await seo.GET()).status).toBe(200);

  cookies.clear();
  expect((await seo.PUT(json({}))).status).toBe(401);
});

describe("uploading images to a full demo", () => {
  const name = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}.png`;
  const seedMedia = (ageMinutes: number) =>
    writeJson(
      dataPath("media.json"),
      Array.from({ length: DEMO_LIMITS.media }, (_, i): MediaRecord => ({
        name: name(i),
        originalName: "seed.png",
        folderId: null,
        size: 1,
        createdAt: new Date(Date.now() - ageMinutes * 60_000).toISOString(),
      })),
    );
  function image(folderId = "") {
    const form = new FormData();
    form.append("file", new File([new Uint8Array(4)], "new.png"));
    form.append("folderId", folderId);
    return new Request("http://localhost/x", { method: "POST", body: form });
  }

  it("makes room by dropping old images no doc uses", async () => {
    await seedMedia(60);
    await createDoc({ content: `![](/api/media/${name(7)})`, folderId: null });
    expect((await media.POST(image())).status).toBe(201);
    const left = await listMedia();
    expect(left.map((m) => m.originalName).sort()).toEqual(["new.png", "seed.png"]);
    expect(left.some((m) => m.name === name(7))).toBe(true);
  });

  it("spares fresh images, which may sit in an unsaved draft", async () => {
    await seedMedia(1);
    const res = await media.POST(image());
    expect(res.status).toBe(409);
    expect(await listMedia()).toHaveLength(DEMO_LIMITS.media);
  });

  it("refuses a folder that does not exist", async () => {
    expect((await media.POST(image("x".repeat(5000)))).status).toBe(404);
    expect(await listMedia()).toHaveLength(0);
  });
});

it("reuses the visitor's admin session instead of opening another", async () => {
  await demo.POST();
  const token = cookies.get("mr_admin");
  expect((await demo.POST()).status).toBe(200);
  expect(cookies.get("mr_admin")).toBe(token);
});
