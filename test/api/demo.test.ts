// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/config/env";
import { resetDataDir } from "../helpers";

const browser = { cookies: new Map<string, string>(), headers: new Headers() };

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (browser.cookies.has(name) ? { name, value: browser.cookies.get(name)! } : undefined),
    set: (name: string, value: string) => void browser.cookies.set(name, value),
    delete: (name: string) => void browser.cookies.delete(name),
  }),
  headers: async () => browser.headers,
}));

const demo = await import("@/app/api/auth/demo/route");
const docs = await import("@/app/api/docs/route");
const seo = await import("@/app/api/settings/seo/route");
const ogImage = await import("@/app/api/settings/seo/og-image/route");

const json = (method: string, body: unknown) =>
  new Request("http://localhost/x", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

beforeEach(async () => {
  await resetDataDir();
  browser.cookies.clear();
  browser.headers = new Headers();
});
afterEach(() => {
  env.DEMO_MODE = false;
});

describe("demo login", () => {
  it("does not exist on a normal site", async () => {
    expect((await demo.POST()).status).toBe(404);
    expect(browser.cookies.size).toBe(0);
  });

  it("opens an admin session in the demo", async () => {
    env.DEMO_MODE = true;
    expect((await docs.POST(json("POST", { content: "# a" }))).status).toBe(401);
    expect((await demo.POST()).status).toBe(200);
    expect((await docs.POST(json("POST", { content: "# a" }))).status).toBe(201);
  });

  it("refuses requests started by another site", async () => {
    env.DEMO_MODE = true;
    browser.headers = new Headers({ "sec-fetch-site": "cross-site" });
    expect((await demo.POST()).status).toBe(403);
  });
});

describe("demo SEO settings", () => {
  it("can be read but not changed", async () => {
    env.DEMO_MODE = true;
    await demo.POST();
    expect((await seo.GET()).status).toBe(200);
    expect((await seo.PUT(json("PUT", {}))).status).toBe(403);
    expect((await ogImage.POST(new Request("http://localhost/x", { method: "POST" }))).status).toBe(403);
    expect((await ogImage.DELETE()).status).toBe(403);
  });
});
