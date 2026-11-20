import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getDoc, listDocs } from "@/services/docs/docs.store";
import type { DocRecord } from "@/services/docs/types";
import { findFolderByPath, folderChain, listFolders } from "@/services/folders/folders.store";
import { subtreeIds } from "@/services/folders/tree";
import type { FolderRecord } from "@/services/folders/types";
import { findShareByToken } from "./shares.store";
import { shareReadable, shareSeenCookie, type ShareRecord } from "./types";

/**
 * What a link opens. A folder link opens its folder and every folder below it,
 * whatever their own access says, and the docs in them — read live, so a doc
 * moved in later shows up and one moved out goes away.
 */
export type ShareScope =
  | { kind: "doc"; doc: DocRecord }
  | { kind: "folder"; root: FolderRecord; folders: FolderRecord[]; docs: DocRecord[] };

async function loadScope(share: ShareRecord): Promise<ShareScope | null> {
  if (share.kind === "doc") {
    const doc = await getDoc(share.targetId);
    return doc ? { kind: "doc", doc } : null;
  }
  const all = await listFolders();
  const root = all.find((f) => f.id === share.targetId);
  if (!root) return null;
  const ids = subtreeIds(all, root.id);
  const docs = (await listDocs()).filter((d) => d.folderId !== null && ids.has(d.folderId));
  return { kind: "folder", root, folders: all.filter((f) => ids.has(f.id)), docs };
}

/**
 * What a visitor holding `token` may see, or nothing. Every reason a link
 * fails (unknown, expired, revoked, out of views, target deleted) looks the
 * same from outside. A share never touches the folder grants: it opens its
 * own scope and nothing else on the site.
 *
 * `cache` makes it once per request: metadata and page share it.
 */
export const resolveShare = cache(async (token: string) => {
  const share = await findShareByToken(token);
  if (!share) return null;
  const seenBefore = (await cookies()).get(shareSeenCookie(share.id))?.value === "1";
  if (!shareReadable(share, seenBefore)) return null;
  const scope = await loadScope(share);
  return scope ? { share, scope, seenBefore } : null;
});

/** Every doc the link opens. */
export const scopeDocs = (scope: ShareScope): DocRecord[] => (scope.kind === "doc" ? [scope.doc] : scope.docs);

/** A folder of a folder link, by slugs below its root (`[]` is the root itself). */
export function scopeFolder(scope: ShareScope, slugs: string[]): FolderRecord | null {
  if (scope.kind !== "folder") return null;
  return slugs.length === 0 ? scope.root : findFolderByPath(scope.folders, slugs, scope.root.id);
}

/** A doc of a folder link, by slug. */
export function scopeDoc(scope: ShareScope, slug: string): DocRecord | null {
  return scope.kind === "folder" ? (scope.docs.find((d) => d.slug === slug) ?? null) : null;
}

/** Root → `folderId` within a folder link: the chain stops at the root, since nothing above it is in scope. */
export function scopeChain(scope: ShareScope, folderId: string): FolderRecord[] {
  return scope.kind === "folder" ? folderChain(scope.folders, folderId) : [];
}
