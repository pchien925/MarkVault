// @vitest-environment node
// Node, not jsdom: jsdom's FormData/File are not the ones undici's Request can read.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/config/env";
import { resetDataDir } from "../helpers";

/**
 * A fake browser: `next/headers` reads and writes this cookie jar, so each
 * test can switch between "admin", "visitor who unlocked" and "stranger".
 */
const browser = { cookies: new Map<string, string>(), headers: new Headers() };

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (browser.cookies.has(name) ? { name, value: browser.cookies.get(name)! } : undefined),
    set: (name: string, value: string) => void browser.cookies.set(name, value),
    delete: (name: string) => void browser.cookies.delete(name),
  }),
  headers: async () => browser.headers,
}));

const login = await import("@/app/api/auth/login/route");
const folders = await import("@/app/api/folders/route");
const folder = await import("@/app/api/folders/[id]/route");
const unlock = await import("@/app/api/folders/[id]/unlock/route");
const docs = await import("@/app/api/docs/route");
const doc = await import("@/app/api/docs/[id]/route");
const bulk = await import("@/app/api/docs/bulk/route");
const tags = await import("@/app/api/tags/route");
const tag = await import("@/app/api/tags/[name]/route");
const media = await import("@/app/api/media/route");
const mediaFile = await import("@/app/api/media/[name]/route");

const params = <T,>(value: T) => ({ params: Promise.resolve(value) });
const json = (body: unknown, init: RequestInit = {}) =>
  new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), ...init });

function asStranger() {
  browser.cookies = new Map();
}

async function asAdmin() {
  asStranger();
  const res = await login.POST(json({ password: process.env.ADMIN_PASSWORD }));
  expect(res.status).toBe(200);
}

async function body<T = { data: unknown; code?: string }>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

beforeEach(async () => {
  await resetDataDir();
  asStranger();
});

describe("admin auth", () => {
  it("rejects a wrong password and anonymous writes", async () => {
    expect((await login.POST(json({ password: "nope" }))).status).toBe(401);
    expect((await folders.POST(json({ name: "x", access: "public" }))).status).toBe(401);
    expect((await docs.POST(json({ content: "# hi" }))).status).toBe(401);
  });

  it("logs out existing admin sessions when ADMIN_PASSWORD changes", async () => {
    await asAdmin();
    expect((await folders.POST(json({ name: "trước", access: "public" }))).status).toBe(201);
    const original = env.ADMIN_PASSWORD;
    try {
      env.ADMIN_PASSWORD = "a-brand-new-password";
      expect((await folders.POST(json({ name: "sau", access: "public" }))).status).toBe(401);
    } finally {
      env.ADMIN_PASSWORD = original;
    }
    // Back to the password the session was opened with: valid again.
    expect((await folders.POST(json({ name: "lại", access: "public" }))).status).toBe(201);
  });
});

describe("private folders end to end", () => {
  async function setup() {
    await asAdmin();
    const priv = (await body<{ data: { id: string } }>(await folders.POST(json({ name: "Riêng", access: "private", password: "pw-1" })))).data;
    const inner = (await body<{ data: { id: string } }>(await folders.POST(json({ name: "Trong", parentId: priv.id, access: "inherit" })))).data;

    const form = new FormData();
    form.set("file", new File([new Uint8Array([137, 80, 78, 71])], "pic.png"));
    form.set("folderId", inner.id);
    const img = (await body<{ data: { url: string; name: string } }>(await media.POST(new Request("http://localhost/x", { method: "POST", body: form })))).data;

    const secret = (await body<{ data: { id: string; slug: string } }>(
      await docs.POST(json({ content: `# Bí mật\n\nnội dung kín\n\n![](${img.url})`, folderId: inner.id })),
    )).data;
    const open = (await body<{ data: { id: string } }>(await docs.POST(json({ content: "# Công khai\n\nnội dung mở" })))).data;
    asStranger();
    return { priv, inner, img, secret, open };
  }

  it("hides private docs, their search hits and images from strangers", async () => {
    const { secret, open, img, inner } = await setup();

    const list = await body<{ data: { id: string }[] }>(await docs.GET(new Request("http://localhost/api/docs")));
    expect(list.data.map((d) => d.id)).toEqual([open.id]);

    const search = await body<{ data: unknown[] }>(await docs.GET(new Request("http://localhost/api/docs?q=noi dung kin")));
    expect(search.data).toHaveLength(0);

    expect((await doc.GET(new Request("http://localhost"), params({ id: secret.id }))).status).toBe(404);
    expect((await mediaFile.GET(new Request("http://localhost"), params({ name: img.name }))).status).toBe(404);

    const tree = await body<{ data: { id: string; locked: boolean }[] }>(await folders.GET());
    expect(tree.data).toEqual([expect.objectContaining({ locked: true })]);
    expect(tree.data.some((f) => f.id === inner.id)).toBe(false);
  });

  it("unlocks with the right password, including inherit subfolders and images", async () => {
    const { priv, secret, img } = await setup();

    expect((await unlock.POST(json({ password: "wrong" }), params({ id: priv.id }))).status).toBe(401);
    expect((await unlock.POST(json({ password: "pw-1" }), params({ id: priv.id }))).status).toBe(200);

    const res = await doc.GET(new Request("http://localhost"), params({ id: secret.id }));
    expect(res.status).toBe(200);
    expect((await body<{ data: { content: string } }>(res)).data.content).toContain("nội dung kín");

    const search = await body<{ data: unknown[] }>(await docs.GET(new Request("http://localhost/api/docs?q=noi dung kin")));
    expect(search.data).toHaveLength(1);

    const image = await mediaFile.GET(new Request("http://localhost"), params({ name: img.name }));
    expect(image.status).toBe(200);
    expect(image.headers.get("cache-control")).toBe("private, no-store");
  });

  it("locks everyone out again when the admin changes the password", async () => {
    const { priv, secret } = await setup();
    await unlock.POST(json({ password: "pw-1" }), params({ id: priv.id }));
    const visitorCookies = new Map(browser.cookies);

    await asAdmin();
    const patch = new Request("http://localhost/x", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "pw-2" }),
    });
    expect((await folder.PATCH(patch, params({ id: priv.id }))).status).toBe(200);

    browser.cookies = visitorCookies;
    expect((await doc.GET(new Request("http://localhost"), params({ id: secret.id }))).status).toBe(404);
    expect((await unlock.POST(json({ password: "pw-2" }), params({ id: priv.id }))).status).toBe(200);
    expect((await doc.GET(new Request("http://localhost"), params({ id: secret.id }))).status).toBe(200);
  });

  it("lets the admin read everything", async () => {
    const { secret } = await setup();
    await asAdmin();
    expect((await doc.GET(new Request("http://localhost"), params({ id: secret.id }))).status).toBe(200);
  });
});

describe("uploads", () => {
  it("accepts several markdown files and reports the bad ones", async () => {
    await asAdmin();
    const form = new FormData();
    form.append("files", new File(["# Một"], "mot.md"));
    form.append("files", new File(["hai"], "hai.markdown"));
    form.append("files", new File(["x"], "virus.exe"));
    form.set("tags", "a, b");
    const res = await docs.POST(new Request("http://localhost/x", { method: "POST", body: form }));
    expect(res.status).toBe(201);
    const { data } = await body<{ data: { created: { title: string; tags: string[] }[]; errors: { name: string }[] } }>(res);
    expect(data.created.map((d) => d.title)).toEqual(["Một", "hai"]);
    expect(data.created[0].tags).toEqual(["a", "b"]);
    expect(data.errors.map((e) => e.name)).toEqual(["virus.exe"]);
  });
});

describe("bulk doc updates", () => {
  const patch = (b: unknown) => json(b, { method: "PATCH" });

  it("moves and retags several docs for the admin only", async () => {
    await asAdmin();
    const dest = (await body<{ data: { id: string } }>(await folders.POST(json({ name: "Đích", access: "public" })))).data;
    const ids: string[] = [];
    for (const content of ["# Một", "# Hai"]) {
      ids.push((await body<{ data: { id: string } }>(await docs.POST(json({ content })))).data.id);
    }

    const res = await bulk.PATCH(patch({ ids, folderId: dest.id, tags: { mode: "add", values: ["gom"] } }));
    expect(res.status).toBe(200);
    const listed = (await body<{ data: { id: string; folderId: string | null; tags: string[] }[] }>(
      await docs.GET(new Request(`http://localhost/x?folder=${dest.id}`)),
    )).data;
    expect(listed.map((d) => d.id).sort()).toEqual([...ids].sort());
    expect(listed.every((d) => d.tags.includes("gom"))).toBe(true);

    expect((await bulk.PATCH(patch({ ids, folderId: "missing" }))).status).toBe(404);
    expect((await bulk.PATCH(patch({ ids }))).status).toBe(400);
    expect((await bulk.PATCH(patch({ ids: [], folderId: null }))).status).toBe(400);

    asStranger();
    expect((await bulk.PATCH(patch({ ids, folderId: null }))).status).toBe(401);
  });
});

describe("tags", () => {
  it("lets the admin create, rename and delete tags across docs", async () => {
    expect((await tags.GET()).status).toBe(401);
    expect((await tags.POST(json({ name: "x" }))).status).toBe(401);

    await asAdmin();
    expect((await tags.POST(json({ name: "Ghi chú" }))).status).toBe(201);
    expect((await tags.POST(json({ name: "ghi chú" }))).status).toBe(409);
    expect((await tags.POST(json({ name: " " }))).status).toBe(400);
    const id = (await body<{ data: { id: string } }>(await docs.POST(json({ content: "# A", tags: ["ghi chú"] })))).data.id;

    const renamed = await tag.PATCH(json({ name: "Nháp" }, { method: "PATCH" }), params({ name: encodeURIComponent("ghi chú") }));
    expect(renamed.status).toBe(200);
    expect((await body<{ data: { name: string } }>(renamed)).data.name).toBe("nháp");
    expect((await body<{ data: { name: string; count: number }[] }>(await tags.GET())).data).toEqual([{ name: "nháp", count: 1 }]);

    expect((await tag.DELETE(new Request("http://localhost/x", { method: "DELETE" }), params({ name: "nháp" }))).status).toBe(200);
    expect((await tag.DELETE(new Request("http://localhost/x", { method: "DELETE" }), params({ name: "nháp" }))).status).toBe(404);
    const list = (await body<{ data: { id: string; tags: string[] }[] }>(await docs.GET(new Request("http://localhost/x")))).data;
    expect(list.find((d) => d.id === id)!.tags).toEqual([]);
  });
});
