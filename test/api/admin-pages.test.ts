// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDataDir } from "../helpers";

/**
 * Admin pages must check the session themselves: the `(panel)` layout's check
 * does not stop a page rendering into the RSC payload, and `proxy.ts` lets any
 * `mr_admin` cookie through.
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

// The page's own code is under test, not the editor it hands its data to.
vi.mock("@/components/admin/Editor", () => ({ Editor: () => null }));

const readDocContent = vi.fn();
const listFolders = vi.fn();
vi.mock("@/services/docs/docs.store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/docs/docs.store")>();
  readDocContent.mockImplementation(actual.readDocContent);
  return { ...actual, readDocContent };
});
vi.mock("@/services/folders/folders.store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/folders/folders.store")>();
  listFolders.mockImplementation(actual.listFolders);
  return { ...actual, listFolders };
});

const login = await import("@/app/api/auth/login/route");
const { createDoc } = await import("@/services/docs/docs.store");
const EditDocPage = (await import("@/app/admin/(panel)/edit/[id]/page")).default;
const NewDocPage = (await import("@/app/admin/(panel)/new/page")).default;

async function asAdmin() {
  browser.cookies = new Map();
  const req = new Request("http://localhost/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: process.env.ADMIN_PASSWORD }),
  });
  expect((await login.POST(req)).status).toBe(200);
}

const isRedirect = (error: unknown) =>
  typeof (error as { digest?: unknown })?.digest === "string" && (error as { digest: string }).digest.startsWith("NEXT_REDIRECT");

let docId: string;

beforeEach(async () => {
  await resetDataDir();
  browser.cookies = new Map();
  docId = (await createDoc({ content: "# Secret\n\nprivate body", folderId: null })).id;
  readDocContent.mockClear();
  listFolders.mockClear();
});

describe.each([
  ["no cookie", () => undefined],
  ["a made-up cookie", () => void browser.cookies.set("mr_admin", "fake")],
])("admin pages with %s", (_label, setup) => {
  it("edit page redirects before reading the doc", async () => {
    setup();
    const error = await EditDocPage({ params: Promise.resolve({ id: docId }) }).catch((e: unknown) => e);
    expect(isRedirect(error)).toBe(true);
    expect(readDocContent).not.toHaveBeenCalled();
  });

  it("new page redirects before reading the folders", async () => {
    setup();
    const error = await NewDocPage({ searchParams: Promise.resolve({}) }).catch((e: unknown) => e);
    expect(isRedirect(error)).toBe(true);
    expect(listFolders).not.toHaveBeenCalled();
  });
});

describe("admin pages as admin", () => {
  it("render with the doc's content", async () => {
    await asAdmin();
    const page = await EditDocPage({ params: Promise.resolve({ id: docId }) });
    expect(JSON.stringify(page)).toContain("private body");
    await expect(NewDocPage({ searchParams: Promise.resolve({}) })).resolves.toBeTruthy();
  });
});
