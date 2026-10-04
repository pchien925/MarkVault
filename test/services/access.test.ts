import { describe, expect, it } from "vitest";
import { canRead, createAccessChecker, effectivePolicy } from "@/services/access";
import type { FolderAccess, FolderRecord } from "@/services/folders/types";

function folder(id: string, parentId: string | null, access: FolderAccess, withPassword = true): FolderRecord {
  return {
    id,
    name: id,
    slug: id,
    parentId,
    access,
    password: withPassword ? { hash: "h", salt: "s" } : null,
    passwordVersion: 1,
    createdAt: "",
    updatedAt: "",
  };
}

// root
// ├─ pub (public)
// │   └─ pubChild (inherit)
// └─ priv (private)
//     ├─ privChild (inherit)
//     │   └─ grandChild (inherit)
//     ├─ ownPriv (private, own password)
//     └─ openChild (public)
const folders = [
  folder("pub", null, "public"),
  folder("pubChild", "pub", "inherit"),
  folder("priv", null, "private"),
  folder("privChild", "priv", "inherit"),
  folder("grandChild", "privChild", "inherit"),
  folder("ownPriv", "priv", "private"),
  folder("openChild", "priv", "public"),
  folder("inheritRoot", null, "inherit"),
];
const byId = new Map(folders.map((f) => [f.id, f]));

describe("effectivePolicy", () => {
  it("treats the root and inherit-to-root folders as public", () => {
    expect(effectivePolicy(byId, null).isPrivate).toBe(false);
    expect(effectivePolicy(byId, "inheritRoot").isPrivate).toBe(false);
    expect(effectivePolicy(byId, "pubChild").isPrivate).toBe(false);
  });

  it("resolves inherit to the nearest private ancestor", () => {
    expect(effectivePolicy(byId, "grandChild")).toMatchObject({ isPrivate: true, folderId: "priv" });
  });

  it("lets a child override with its own private password or public", () => {
    expect(effectivePolicy(byId, "ownPriv")).toMatchObject({ isPrivate: true, folderId: "ownPriv" });
    expect(effectivePolicy(byId, "openChild").isPrivate).toBe(false);
  });

  it("does not loop on a corrupt parent cycle", () => {
    const a = folder("a", "b", "inherit");
    const b = folder("b", "a", "inherit");
    expect(effectivePolicy(new Map([["a", a], ["b", b]]), "a").isPrivate).toBe(false);
  });
});

describe("canRead", () => {
  const anon = { isAdmin: false, grants: [] };

  it("lets anyone read public and admins read everything", () => {
    expect(canRead(effectivePolicy(byId, "pub"), anon)).toBe(true);
    expect(canRead(effectivePolicy(byId, "priv"), { isAdmin: true, grants: [] })).toBe(true);
  });

  it("needs a grant for the governing folder at the current password version", () => {
    const policy = effectivePolicy(byId, "grandChild");
    expect(canRead(policy, anon)).toBe(false);
    expect(canRead(policy, { isAdmin: false, grants: [{ folderId: "priv", passwordVersion: 1 }] })).toBe(true);
    expect(canRead(policy, { isAdmin: false, grants: [{ folderId: "priv", passwordVersion: 0 }] })).toBe(false);
  });

  it("does not let a parent's grant open a child with its own password", () => {
    const ctx = { isAdmin: false, grants: [{ folderId: "priv", passwordVersion: 1 }] };
    expect(canRead(effectivePolicy(byId, "ownPriv"), ctx)).toBe(false);
  });

  it("keeps a passwordless private folder admin-only", () => {
    const lone = folder("lone", null, "private", false);
    const policy = effectivePolicy(new Map([["lone", lone]]), "lone");
    expect(canRead(policy, { isAdmin: false, grants: [{ folderId: "lone", passwordVersion: 1 }] })).toBe(false);
  });
});

describe("createAccessChecker", () => {
  it("answers per folder for one visitor", () => {
    const check = createAccessChecker(folders, { isAdmin: false, grants: [{ folderId: "priv", passwordVersion: 1 }] });
    expect(check.canRead("privChild")).toBe(true);
    expect(check.canRead("ownPriv")).toBe(false);
    expect(check.canRead(null)).toBe(true);
  });
});
