import { beforeEach, describe, expect, it } from "vitest";
import { dataPath } from "@/lib/data-dir";
import { readJson, writeJson } from "@/lib/json-store";
import { isSubtreePublic, subtreeIds } from "@/services/folders/tree";
import type { FolderRecord } from "@/services/folders/types";
import {
  createShare,
  deleteSharesFor,
  findShareByToken,
  listShares,
  recordView,
  revokeShare,
} from "@/services/shares/shares.store";
import { shareReadable, shareStatus, type ShareRecord } from "@/services/shares/types";
import { resetDataDir } from "../helpers";

beforeEach(resetDataDir);

const inDays = (days: number, from = new Date()) => new Date(from.getTime() + days * 86_400_000).toISOString();

const base: ShareRecord = {
  id: "s1",
  token: "t",
  kind: "doc",
  targetId: "d1",
  label: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  expiresAt: "2026-01-08T00:00:00.000Z",
  maxViews: null,
  viewCount: 0,
  lastViewedAt: null,
  revokedAt: null,
};
const now = new Date("2026-01-02T00:00:00.000Z");

describe("shareStatus", () => {
  it("covers every state, hard stops first", () => {
    expect(shareStatus(base, now)).toBe("active");
    expect(shareStatus({ ...base, maxViews: 2, viewCount: 2 }, now)).toBe("exhausted");
    expect(shareStatus({ ...base, expiresAt: now.toISOString() }, now)).toBe("expired");
    expect(shareStatus({ ...base, maxViews: 1, viewCount: 1, revokedAt: now.toISOString() }, now)).toBe("revoked");
  });

  it("lets a browser that already counted keep reading an exhausted link, not an expired one", () => {
    const exhausted = { ...base, maxViews: 1, viewCount: 1 };
    expect(shareReadable(exhausted, false, now)).toBe(false);
    expect(shareReadable(exhausted, true, now)).toBe(true);
    expect(shareReadable({ ...exhausted, expiresAt: now.toISOString() }, true, now)).toBe(false);
  });
});

describe("shares store", () => {
  it("creates, finds by token, revokes and counts views up to the limit", async () => {
    const share = await createShare({ kind: "doc", targetId: "d1", expiresAt: inDays(1), maxViews: 2, label: "gửi A" });
    expect(share.token).toMatch(/^[\w-]{43}$/);
    expect((await findShareByToken(share.token))?.id).toBe(share.id);
    expect(await findShareByToken("nope")).toBeNull();

    expect(await recordView(share.id)).toBe(true);
    expect(await recordView(share.id)).toBe(true);
    expect(await recordView(share.id)).toBe(false);
    const [listed] = await listShares({ kind: "doc", targetId: "d1" });
    expect(listed).toMatchObject({ viewCount: 2, status: "exhausted" });

    expect((await revokeShare(share.id)).status).toBe("revoked");
  });

  it("rejects an expiry in the past or too far ahead", async () => {
    await expect(createShare({ kind: "doc", targetId: "d1", expiresAt: inDays(-1), maxViews: null, label: null })).rejects.toThrow();
    await expect(createShare({ kind: "doc", targetId: "d1", expiresAt: inDays(91), maxViews: null, label: null })).rejects.toThrow();
  });

  it("does not lose records under concurrent writes", async () => {
    await Promise.all(Array.from({ length: 10 }, () => createShare({ kind: "doc", targetId: "d1", expiresAt: inDays(1), maxViews: null, label: null })));
    expect(await listShares()).toHaveLength(10);
  });

  it("drops links dead for over 30 days, and a doc's links with the doc", async () => {
    const keep = await createShare({ kind: "doc", targetId: "d1", expiresAt: inDays(1), maxViews: null, label: null });
    const file = dataPath("shares.json");
    const stored = await readJson<ShareRecord[]>(file, []);
    await writeJson(file, [...stored, { ...base, id: "old", token: "old", expiresAt: inDays(-31) }]);

    await createShare({ kind: "doc", targetId: "d2", expiresAt: inDays(1), maxViews: null, label: null });
    expect((await listShares()).map((s) => s.targetId).sort()).toEqual(["d1", "d2"]);

    await deleteSharesFor({ kind: "doc", targetId: "d1" });
    expect((await listShares()).map((s) => s.id)).not.toContain(keep.id);
  });

  it("keeps doc and folder links apart even when their ids match", async () => {
    const forDoc = await createShare({ kind: "doc", targetId: "x", expiresAt: inDays(1), maxViews: null, label: null });
    const forFolder = await createShare({ kind: "folder", targetId: "x", expiresAt: inDays(1), maxViews: null, label: null });
    expect((await listShares({ kind: "folder", targetId: "x" })).map((s) => s.id)).toEqual([forFolder.id]);

    await deleteSharesFor({ kind: "folder", targetId: "x" });
    expect((await listShares()).map((s) => s.id)).toEqual([forDoc.id]);
  });

  it("reads links stored before folder links existed as doc links", async () => {
    const { kind: _kind, targetId: _targetId, ...rest } = base;
    await writeJson(dataPath("shares.json"), [{ ...rest, docId: "legacy", expiresAt: inDays(1) }]);
    expect(await findShareByToken("t")).toMatchObject({ kind: "doc", targetId: "legacy" });
    expect(await findShareByToken("t")).not.toHaveProperty("docId");
  });
});

describe("subtreeIds", () => {
  const folder = (id: string, parentId: string | null): FolderRecord => ({
    id,
    name: id,
    slug: id,
    parentId,
    access: "inherit",
    password: null,
    passwordVersion: 1,
    createdAt: "",
    updatedAt: "",
  });

  it("is the folder and everything below it, at any depth and in any order", () => {
    // Listed child-first, so one pass over the list would miss the grandchild.
    const folders = [folder("c", "b"), folder("b", "a"), folder("a", null), folder("sibling", null), folder("d", "sibling")];
    expect([...subtreeIds(folders, "a")].sort()).toEqual(["a", "b", "c"]);
    expect([...subtreeIds(folders, "c")]).toEqual(["c"]);
  });

  it("calls a subtree public only when no folder in it is private", () => {
    const folders = [folder("a", null), folder("b", "a"), folder("c", "b"), folder("other", null)];
    expect(isSubtreePublic(folders, "a", () => false)).toBe(true);
    expect(isSubtreePublic(folders, "a", (id) => id === "c")).toBe(false);
    // A private folder outside the subtree does not count.
    expect(isSubtreePublic(folders, "a", (id) => id === "other")).toBe(true);
  });
});
