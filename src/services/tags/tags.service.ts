import "server-only";
import { listDocs, replaceTagInDocs } from "../docs/docs.store";
import { deleteTag, ensureTags, listTags, renameTag } from "./tags.store";
import type { TagView } from "./types";

/** Docs written before the registry existed may carry tags it does not know yet. */
async function syncFromDocs() {
  const docs = await listDocs();
  await ensureTags(docs.flatMap((d) => d.tags));
  return docs;
}

/** Every tag with its doc count, by name. */
export async function listTagViews(): Promise<TagView[]> {
  const docs = await syncFromDocs();
  const counts = new Map<string, number>();
  for (const d of docs) for (const t of d.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return (await listTags()).map((t) => ({ name: t.name, count: counts.get(t.name) ?? 0 }));
}

export async function renameTagEverywhere(from: string, to: string): Promise<string> {
  await syncFromDocs();
  const name = await renameTag(from, to);
  await replaceTagInDocs(from, name);
  return name;
}

export async function deleteTagEverywhere(name: string): Promise<void> {
  await syncFromDocs();
  await deleteTag(name);
  await replaceTagInDocs(name, null);
}
