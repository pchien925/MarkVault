import "server-only";
import { randomUUID } from "node:crypto";
import { dataPath } from "@/lib/data-dir";
import { CodedError } from "@/lib/apiError";
import { assertDemoRoom } from "@/lib/demo";
import { readJson, serialised, writeJson } from "@/lib/json-store";
import { slugify } from "@/lib/slug";
import { createAccessChecker, type AccessCtx } from "../access";
import { hashPassword } from "./password";
import type { FolderAccess, FolderRecord, FolderView } from "./types";

const foldersFile = () => dataPath("folders.json");

export function listFolders(): Promise<FolderRecord[]> {
  return readJson<FolderRecord[]>(foldersFile(), []);
}

export async function getFolder(id: string): Promise<FolderRecord | null> {
  return (await listFolders()).find((f) => f.id === id) ?? null;
}

function mutate<T>(task: (folders: FolderRecord[]) => Promise<T>): Promise<T> {
  return serialised(foldersFile(), async () => {
    const folders = await listFolders();
    const result = await task(folders);
    await writeJson(foldersFile(), folders);
    return result;
  });
}

function assertUniqueName(folders: FolderRecord[], parentId: string | null, slug: string, name: string, selfId?: string) {
  if (folders.some((f) => f.parentId === parentId && f.slug === slug && f.id !== selfId)) {
    throw new CodedError("folders.nameExists", 409, { name });
  }
}

/** True when `candidateParent` is `id` itself or sits somewhere below it. */
function isSelfOrDescendant(folders: FolderRecord[], id: string, candidateParent: string | null): boolean {
  const byId = new Map(folders.map((f) => [f.id, f]));
  for (let cur = candidateParent; cur; cur = byId.get(cur)?.parentId ?? null) {
    if (cur === id) return true;
  }
  return false;
}

export interface FolderInput {
  name: string;
  parentId: string | null;
  access: FolderAccess;
  /** Plain text; `null` clears it, `undefined` leaves it alone. */
  password?: string | null;
}

export function createFolder(input: FolderInput): Promise<FolderRecord> {
  return mutate(async (folders) => {
    assertDemoRoom("folders", folders.length + 1);
    if (input.parentId && !folders.some((f) => f.id === input.parentId)) {
      throw new CodedError("folders.notFound", 404);
    }
    const name = input.name.trim();
    const slug = slugify(name) || "folder";
    assertUniqueName(folders, input.parentId, slug, name);
    if (input.access === "private" && !input.password) throw new CodedError("folders.passwordRequired", 400);
    const now = new Date().toISOString();
    const folder: FolderRecord = {
      id: randomUUID(),
      name,
      slug,
      parentId: input.parentId,
      access: input.access,
      password: input.password ? await hashPassword(input.password) : null,
      passwordVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    folders.push(folder);
    return folder;
  });
}

export function updateFolder(id: string, patch: Partial<FolderInput>): Promise<FolderRecord> {
  return mutate(async (folders) => {
    const folder = folders.find((f) => f.id === id);
    if (!folder) throw new CodedError("folders.notFound", 404);

    const parentId = patch.parentId === undefined ? folder.parentId : patch.parentId;
    if (parentId && !folders.some((f) => f.id === parentId)) throw new CodedError("folders.notFound", 404);
    if (isSelfOrDescendant(folders, id, parentId)) throw new CodedError("folders.cycle", 400);

    const name = patch.name?.trim() || folder.name;
    const slug = slugify(name) || "folder";
    assertUniqueName(folders, parentId, slug, name, id);

    if (patch.password !== undefined) {
      folder.password = patch.password ? await hashPassword(patch.password) : null;
      folder.passwordVersion += 1;
    }
    const access = patch.access ?? folder.access;
    if (access === "private" && !folder.password) throw new CodedError("folders.passwordRequired", 400);

    Object.assign(folder, { name, slug, parentId, access, updatedAt: new Date().toISOString() });
    return folder;
  });
}

/** Removes an empty folder. `hasDocs` is asked by the caller, which owns the docs index. */
export function deleteFolder(id: string, hasDocs: (folderId: string) => Promise<boolean>): Promise<void> {
  return mutate(async (folders) => {
    const i = folders.findIndex((f) => f.id === id);
    if (i < 0) throw new CodedError("folders.notFound", 404);
    if (folders.some((f) => f.parentId === id) || (await hasDocs(id))) {
      throw new CodedError("folders.notEmpty", 409);
    }
    folders.splice(i, 1);
  });
}

/**
 * The folder a `/f/a/b` URL names, walking slugs from the root — or from
 * `fromId`, so a path that starts there can never name a folder outside it.
 */
export function findFolderByPath(folders: FolderRecord[], slugs: string[], fromId: string | null = null): FolderRecord | null {
  let parentId: string | null = fromId;
  let found: FolderRecord | null = null;
  for (const slug of slugs) {
    found = folders.find((f) => f.parentId === parentId && f.slug === slug) ?? null;
    if (!found) return null;
    parentId = found.id;
  }
  return found;
}

/** The chain root → `id`, for breadcrumbs and paths. */
export function folderChain(folders: FolderRecord[], id: string | null): FolderRecord[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: FolderRecord[] = [];
  const seen = new Set<string>();
  for (let cur = id ? byId.get(id) : undefined; cur && !seen.has(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined) {
    seen.add(cur.id);
    chain.unshift(cur);
  }
  return chain;
}

/**
 * Safe-to-send views of the folders this visitor may see, sorted by path,
 * with their lock state.
 *
 * A locked folder is listed (with its lock) only where its parent is open, so
 * the names inside a locked folder do not leak — except on the way to a
 * folder the visitor can read, so the tree still reaches it.
 */
export function toFolderViews(folders: FolderRecord[], ctx: AccessCtx): FolderView[] {
  const access = createAccessChecker(folders, ctx);
  const byId = new Map(folders.map((f) => [f.id, f]));
  const visible = new Set<string>();
  for (const f of folders) {
    const parentOpen = f.parentId === null || access.canRead(f.parentId);
    if (!access.canRead(f.id) && !parentOpen) continue;
    for (let cur: FolderRecord | undefined = f; cur && !visible.has(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined) {
      visible.add(cur.id);
    }
  }
  return folders
    .filter((f) => visible.has(f.id))
    .map((f) => ({
      id: f.id,
      name: f.name,
      slug: f.slug,
      parentId: f.parentId,
      access: f.access,
      hasPassword: f.password !== null,
      path: folderChain(folders, f.id)
        .map((c) => c.slug)
        .join("/"),
      isPrivate: access.policyOf(f.id).isPrivate,
      locked: !access.canRead(f.id),
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}
