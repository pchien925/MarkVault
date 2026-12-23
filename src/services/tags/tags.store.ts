import "server-only";
import { CodedError } from "@/lib/apiError";
import { dataPath } from "@/lib/data-dir";
import { assertDemoRoom, hasDemoRoom } from "@/lib/demo";
import { readJson, serialised, writeJson } from "@/lib/json-store";
import type { TagRecord } from "./types";

const tagsFile = () => dataPath("tags.json");

/** Tags are case-insensitive and stored lowercase, like on docs. */
export function normaliseTagName(name: string): string {
  return name.trim().toLowerCase();
}

export async function listTags(): Promise<TagRecord[]> {
  const tags = await readJson<TagRecord[]>(tagsFile(), []);
  return tags.sort((a, b) => a.name.localeCompare(b.name));
}

function mutate<T>(task: (tags: TagRecord[]) => T | Promise<T>): Promise<T> {
  return serialised(tagsFile(), async () => {
    const tags = await readJson<TagRecord[]>(tagsFile(), []);
    const result = await task(tags);
    await writeJson(tagsFile(), tags);
    return result;
  });
}

/**
 * Registers any of `names` not yet known; a no-op (and no write) when all are.
 * A full demo registry skips the rest instead of throwing: by now the doc is
 * already on disk, and reads call this too.
 */
export async function ensureTags(names: string[]): Promise<void> {
  const wanted = [...new Set(names.map(normaliseTagName).filter(Boolean))];
  if (wanted.length === 0) return;
  const known = new Set((await listTags()).map((t) => t.name));
  if (wanted.every((n) => known.has(n)) || !hasDemoRoom("tags", known.size + 1)) return;
  await mutate((tags) => {
    const now = new Date().toISOString();
    for (const name of wanted) {
      if (!hasDemoRoom("tags", tags.length + 1)) break;
      if (!tags.some((t) => t.name === name)) tags.push({ name, createdAt: now });
    }
  });
}

export function createTag(input: string): Promise<TagRecord> {
  return mutate((tags) => {
    assertDemoRoom("tags", tags.length + 1);
    const name = normaliseTagName(input);
    if (tags.some((t) => t.name === name)) throw new CodedError("tags.nameExists", 409, { name });
    const tag: TagRecord = { name, createdAt: new Date().toISOString() };
    tags.push(tag);
    return tag;
  });
}

/** Renames in the registry only; the caller rewrites the docs. Returns the new name. */
export function renameTag(from: string, to: string): Promise<string> {
  return mutate((tags) => {
    const oldName = normaliseTagName(from);
    const newName = normaliseTagName(to);
    const tag = tags.find((t) => t.name === oldName);
    if (!tag) throw new CodedError("tags.notFound", 404);
    if (newName !== oldName && tags.some((t) => t.name === newName)) {
      throw new CodedError("tags.nameExists", 409, { name: newName });
    }
    tag.name = newName;
    return newName;
  });
}

/** Removes from the registry only; the caller strips it from the docs. */
export function deleteTag(input: string): Promise<void> {
  return mutate((tags) => {
    const i = tags.findIndex((t) => t.name === normaliseTagName(input));
    if (i < 0) throw new CodedError("tags.notFound", 404);
    tags.splice(i, 1);
  });
}
