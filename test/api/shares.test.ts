// @vitest-environment node
// Node, not jsdom: jsdom's FormData/File are not the ones undici's Request can read.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDataDir } from "../helpers";

/** A fake browser, as in `routes.test.ts`: `next/headers` reads and writes this jar. */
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
const docs = await import("@/app/api/docs/route");
const doc = await import("@/app/api/docs/[id]/route");
const media = await import("@/app/api/media/route");
const shares = await import("@/app/api/shares/route");
const share = await import("@/app/api/shares/[id]/route");
const view = await import("@/app/api/shares/view/[token]/route");
const shareMedia = await import("@/app/api/shares/media/[token]/[name]/route");
const { resolveShare, scopeDoc, scopeDocs, scopeFolder } = await import("@/services/shares/visit");

const params = <T,>(value: T) => ({ params: Promise.resolve(value) });
const req = (method = "GET", payload?: unknown) =>
  new Request("http://localhost/x", {
    method,
    ...(payload !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }),
  });
const data = async <T,>(res: Response) => ((await res.json()) as { data: T }).data;
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const asStranger = () => void (browser.cookies = new Map());
async function asAdmin() {
  asStranger();
  expect((await login.POST(req("POST", { password: process.env.ADMIN_PASSWORD }))).status).toBe(200);
}

beforeEach(async () => {
  await resetDataDir();
  asStranger();
});

async function setup() {
  await asAdmin();
  const priv = await data<{ id: string }>(await folders.POST(req("POST", { name: "Riêng", access: "private", password: "pw-1" })));
  const upload = async (folderId = priv.id) => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array([137, 80, 78, 71])], "pic.png"));
    form.set("folderId", folderId);
    return data<{ url: string; name: string }>(await media.POST(new Request("http://localhost/x", { method: "POST", body: form })));
  };
  const img = await upload();
  const otherImg = await upload();
  const secret = await data<{ id: string; slug: string }>(await docs.POST(req("POST", { content: `# Bí mật\n\n![](${img.url})`, folderId: priv.id })));
  const sibling = await data<{ id: string; slug: string }>(await docs.POST(req("POST", { content: `# Khác\n\n![](${otherImg.url})`, folderId: priv.id })));
  return { priv, img, otherImg, secret, sibling, upload };
}

/**
 * `setup` plus, inside the private folder, a subfolder with its own password
 * holding `deep`, and a public folder beside it holding `outside`.
 */
async function setupTree() {
  const base = await setup();
  const sub = await data<{ id: string }>(
    await folders.POST(req("POST", { name: "Con", parentId: base.priv.id, access: "private", password: "pw-2" })),
  );
  const pub = await data<{ id: string }>(await folders.POST(req("POST", { name: "Ngoai", access: "public" })));
  const deepImg = await base.upload(sub.id);
  const outsideImg = await base.upload(pub.id);
  const deep = await data<{ id: string; slug: string }>(await docs.POST(req("POST", { content: `# Sâu\n\n![](${deepImg.url})`, folderId: sub.id })));
  const outside = await data<{ id: string; slug: string }>(
    await docs.POST(req("POST", { content: `# Ngoài\n\n![](${outsideImg.url})`, folderId: pub.id })),
  );
  return { ...base, sub, pub, deep, deepImg, outside, outsideImg };
}

async function makeShare(targetId: string, extra: Record<string, unknown> = {}) {
  const res = await shares.POST(req("POST", { kind: "doc", targetId, expiresAt: inDays(1), ...extra }));
  expect(res.status).toBe(201);
  return data<{ id: string; token: string }>(res);
}

describe("share links", () => {
  it("are admin-only to create, list, revoke and delete", async () => {
    const { secret } = await setup();
    const s = await makeShare(secret.id);
    asStranger();
    expect((await shares.GET(req())).status).toBe(401);
    expect((await shares.POST(req("POST", { kind: "doc", targetId: secret.id, expiresAt: inDays(1) }))).status).toBe(401);
    expect((await share.PATCH(req("PATCH", { revoked: true }), params({ id: s.id }))).status).toBe(401);
    expect((await share.DELETE(req("DELETE"), params({ id: s.id }))).status).toBe(401);
  });

  it("open exactly one private doc and its own images to a stranger", async () => {
    const { secret, sibling, img, otherImg } = await setup();
    const s = await makeShare(secret.id);
    asStranger();

    const found = await resolveShare(s.token);
    expect(found?.scope.kind === "doc" && found.scope.doc.id).toBe(secret.id);
    // A doc link has no folder to browse, not even its own doc's.
    expect(found && scopeDoc(found.scope, sibling.slug)).toBeNull();
    expect(found && scopeFolder(found.scope, [])).toBeNull();
    expect(await resolveShare("not-a-token")).toBeNull();

    const image = await shareMedia.GET(req(), params({ token: s.token, name: img.name }));
    expect(image.status).toBe(200);
    expect(image.headers.get("cache-control")).toBe("private, no-store");
    // Same folder, but not in this doc: still closed.
    expect((await shareMedia.GET(req(), params({ token: s.token, name: otherImg.name }))).status).toBe(404);

    // The link grants nothing beyond itself.
    expect((await doc.GET(req(), params({ id: secret.id }))).status).toBe(404);
    expect((await doc.GET(req(), params({ id: sibling.id }))).status).toBe(404);
  });

  it("count one view per browser and stop new viewers at the limit", async () => {
    const { secret } = await setup();
    const s = await makeShare(secret.id, { maxViews: 1 });

    asStranger();
    expect(await data<{ counted: boolean }>(await view.POST(req("POST"), params({ token: s.token })))).toEqual({ counted: true });
    expect(await data<{ counted: boolean }>(await view.POST(req("POST"), params({ token: s.token })))).toEqual({ counted: false });
    const firstVisitor = new Map(browser.cookies);

    asStranger();
    expect(await resolveShare(s.token)).toBeNull();
    expect((await view.POST(req("POST"), params({ token: s.token }))).status).toBe(404);

    browser.cookies = firstVisitor;
    expect(await resolveShare(s.token)).not.toBeNull();

    await asAdmin();
    const [listed] = await data<{ viewCount: number; status: string }[]>(await shares.GET(new Request(`http://localhost/x?kind=doc&targetId=${secret.id}`)));
    expect(listed).toMatchObject({ viewCount: 1, status: "exhausted" });
  });

  it("stop working once revoked, even for a browser that already viewed", async () => {
    const { secret, img } = await setup();
    const s = await makeShare(secret.id);
    asStranger();
    await view.POST(req("POST"), params({ token: s.token }));
    const visitor = new Map(browser.cookies);

    await asAdmin();
    expect((await share.PATCH(req("PATCH", { revoked: true }), params({ id: s.id }))).status).toBe(200);
    browser.cookies = visitor;
    expect(await resolveShare(s.token)).toBeNull();
    expect((await shareMedia.GET(req(), params({ token: s.token, name: img.name }))).status).toBe(404);
  });

  it("reject bad input and go away with their doc", async () => {
    const { secret } = await setup();
    expect((await shares.POST(req("POST", { kind: "doc", targetId: "missing", expiresAt: inDays(1) }))).status).toBe(404);
    expect((await shares.POST(req("POST", { kind: "folder", targetId: "missing", expiresAt: inDays(1) }))).status).toBe(404);
    expect((await shares.POST(req("POST", { kind: "doc", targetId: secret.id, expiresAt: inDays(-1) }))).status).toBe(400);
    expect((await shares.POST(req("POST", { kind: "doc", targetId: secret.id, expiresAt: "tomorrow" }))).status).toBe(400);
    expect((await shares.POST(req("POST", { kind: "file", targetId: secret.id, expiresAt: inDays(1) }))).status).toBe(400);

    const s = await makeShare(secret.id);
    expect((await doc.DELETE(req("DELETE"), params({ id: secret.id }))).status).toBe(200);
    expect(await data<unknown[]>(await shares.GET(req()))).toHaveLength(0);
    asStranger();
    expect(await resolveShare(s.token)).toBeNull();
  });

  it("are refused for public content, which a plain link already opens", async () => {
    const { pub, outside } = await setupTree();
    const root = await data<{ id: string }>(await docs.POST(req("POST", { content: "# Gốc" })));
    for (const target of [
      { kind: "doc", targetId: outside.id },
      { kind: "doc", targetId: root.id },
      { kind: "folder", targetId: pub.id },
    ]) {
      const res = await shares.POST(req("POST", { ...target, expiresAt: inDays(1) }));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { code: string }).code).toBe("shares.publicTarget");
    }
  });

  it("are allowed for a public folder with something private below it, and for that private part", async () => {
    const { pub } = await setupTree();
    const hidden = await data<{ id: string }>(
      await folders.POST(req("POST", { name: "Kín", parentId: pub.id, access: "private", password: "pw-3" })),
    );
    const inside = await data<{ id: string }>(await docs.POST(req("POST", { content: "# Kín", folderId: hidden.id })));
    expect((await shares.POST(req("POST", { kind: "folder", targetId: pub.id, expiresAt: inDays(1) }))).status).toBe(201);
    expect((await shares.POST(req("POST", { kind: "doc", targetId: inside.id, expiresAt: inDays(1) }))).status).toBe(201);
  });
});

describe("folder share links", () => {
  async function shareFolder(folderId: string) {
    const res = await shares.POST(req("POST", { kind: "folder", targetId: folderId, expiresAt: inDays(1) }));
    expect(res.status).toBe(201);
    return data<{ id: string; token: string }>(res);
  }

  it("open every doc below the folder, even behind a subfolder's own password, and nothing else", async () => {
    const { priv, sub, secret, sibling, deep, outside } = await setupTree();
    const s = await shareFolder(priv.id);
    asStranger();

    const found = (await resolveShare(s.token))!;
    expect(found.scope.kind).toBe("folder");
    expect(scopeDocs(found.scope).map((d) => d.id).sort()).toEqual([secret.id, sibling.id, deep.id].sort());

    expect(scopeFolder(found.scope, [])?.id).toBe(priv.id);
    expect(scopeFolder(found.scope, ["con"])?.id).toBe(sub.id);
    expect(scopeDoc(found.scope, deep.slug)?.id).toBe(deep.id);

    // Outside the folder: neither by slug nor by a path that tries to walk out of it.
    expect(scopeDoc(found.scope, outside.slug)).toBeNull();
    expect(scopeFolder(found.scope, ["ngoai"])).toBeNull();
    expect(scopeFolder(found.scope, ["..", "ngoai"])).toBeNull();

    // The link grants nothing on the regular site.
    expect((await doc.GET(req(), params({ id: deep.id }))).status).toBe(404);
  });

  it("serve images of docs inside the folder only", async () => {
    const { priv, img, deepImg, outsideImg } = await setupTree();
    const s = await shareFolder(priv.id);
    asStranger();
    expect((await shareMedia.GET(req(), params({ token: s.token, name: img.name }))).status).toBe(200);
    expect((await shareMedia.GET(req(), params({ token: s.token, name: deepImg.name }))).status).toBe(200);
    expect((await shareMedia.GET(req(), params({ token: s.token, name: outsideImg.name }))).status).toBe(404);
  });

  it("open only the subtree when the shared folder is a subfolder", async () => {
    const { sub, secret, deep } = await setupTree();
    const s = await shareFolder(sub.id);
    asStranger();
    const found = (await resolveShare(s.token))!;
    expect(scopeDocs(found.scope).map((d) => d.id)).toEqual([deep.id]);
    expect(scopeDoc(found.scope, secret.slug)).toBeNull();
  });

  it("go away with their folder", async () => {
    await asAdmin();
    const empty = await data<{ id: string }>(await folders.POST(req("POST", { name: "Trống", access: "private", password: "pw" })));
    const s = await shareFolder(empty.id);
    expect((await folder.DELETE(req("DELETE"), params({ id: empty.id }))).status).toBe(200);
    expect(await data<unknown[]>(await shares.GET(req()))).toHaveLength(0);
    asStranger();
    expect(await resolveShare(s.token)).toBeNull();
  });
});
