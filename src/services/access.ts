import type { FolderRecord } from "./folders/types";

/**
 * Who may read what, as pure functions over the folder list.
 *
 * A folder's `access` is `public`, `private`, or `inherit` (take the nearest
 * ancestor's non-`inherit` setting; the root is public). The private folder
 * that decides the outcome — the "governing" folder — is the one whose
 * password unlocks it, so unlocking a parent also opens its `inherit`
 * children, while a child set to `private` itself needs its own password.
 */

export type Policy =
  | { isPrivate: false }
  | { isPrivate: true; folderId: string; passwordVersion: number; hasPassword: boolean };

export interface Grant {
  folderId: string;
  passwordVersion: number;
}

export interface AccessCtx {
  isAdmin: boolean;
  grants: Grant[];
}

const PUBLIC: Policy = { isPrivate: false };

export function effectivePolicy(byId: Map<string, FolderRecord>, folderId: string | null): Policy {
  const seen = new Set<string>();
  let current = folderId ? byId.get(folderId) : undefined;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    if (current.access === "public") return PUBLIC;
    if (current.access === "private") {
      return {
        isPrivate: true,
        folderId: current.id,
        passwordVersion: current.passwordVersion,
        hasPassword: current.password !== null,
      };
    }
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return PUBLIC;
}

export function canRead(policy: Policy, ctx: AccessCtx): boolean {
  if (!policy.isPrivate || ctx.isAdmin) return true;
  // A private folder without a password is admin-only.
  if (!policy.hasPassword) return false;
  return ctx.grants.some((g) => g.folderId === policy.folderId && g.passwordVersion === policy.passwordVersion);
}

/** Bundles the two for callers checking many folders against one visitor. */
export function createAccessChecker(folders: FolderRecord[], ctx: AccessCtx) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const cache = new Map<string | null, Policy>();
  const policyOf = (folderId: string | null) => {
    let p = cache.get(folderId);
    if (!p) cache.set(folderId, (p = effectivePolicy(byId, folderId)));
    return p;
  };
  return {
    policyOf,
    canRead: (folderId: string | null) => canRead(policyOf(folderId), ctx),
  };
}
