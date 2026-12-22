// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/config/env";
import { apiErrorMessage } from "@/lib/apiError";
import { dataPath } from "@/lib/data-dir";
import { DEMO_LIMITS } from "@/lib/demo";
import { writeFileAtomic, writeJson } from "@/lib/json-store";
import { listDocs } from "@/services/docs/docs.store";
import type { DocRecord } from "@/services/docs/types";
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
