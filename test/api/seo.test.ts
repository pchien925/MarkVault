// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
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
const seo = await import("@/app/api/settings/seo/route");
const ogImage = await import("@/app/api/settings/seo/og-image/route");

const put = (body: unknown) =>
  new Request("http://localhost/x", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function upload() {
  const form = new FormData();
  form.set("file", new File([new Uint8Array([137, 80, 78, 71])], "og.png", { type: "image/png" }));
  return new Request("http://localhost/x", { method: "POST", body: form });
}

const settings = {
  siteName: "Kho",
  titleTemplate: "%s · Kho",
  description: "",
  keywords: [],
  twitterHandle: "",
  allowIndexing: true,
  sitemapEnabled: false,
};

beforeEach(async () => {
  await resetDataDir();
  cookies.clear();
});

describe("seo settings API", () => {
  it("is admin only and validates the body", async () => {
    expect((await seo.GET()).status).toBe(401);
    expect((await seo.PUT(put(settings))).status).toBe(401);
    expect((await ogImage.POST(upload())).status).toBe(401);
    expect((await ogImage.DELETE()).status).toBe(401);

    const res = await login.POST(
      new Request("http://localhost/x", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: process.env.ADMIN_PASSWORD }),
      }),
    );
    expect(res.status).toBe(200);

    expect((await seo.PUT(put({ ...settings, titleTemplate: "Kho" }))).status).toBe(400);
    expect((await seo.PUT(put(settings))).status).toBe(200);
    const got = (await (await seo.GET()).json()) as { data: typeof settings };
    expect(got.data).toMatchObject(settings);

    const uploaded = (await (await ogImage.POST(upload())).json()) as { data: { ogImage: string } };
    expect(uploaded.data.ogImage).toMatch(/^\/api\/media\/.+\.png$/);
    const removed = (await (await ogImage.DELETE()).json()) as { data: { ogImage: string | null } };
    expect(removed.data.ogImage).toBeNull();
  });
});
