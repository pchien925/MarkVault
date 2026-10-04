import "server-only";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import { CodedError } from "@/lib/apiError";
import { dataPath } from "@/lib/data-dir";
import { readJson, serialised, writeFileAtomic, writeJson } from "@/lib/json-store";
import { slugify, uniqueSlug } from "@/lib/slug";
import { deleteMediaFiles, referencedMedia, relinkMedia } from "../media/media.store";
import { normaliseTags, parseMarkdown, titleFromFilename } from "./parse";
import type { DocRecord } from "./types";

const docsIndex = () => dataPath("docs.json");
const docFile = (id: string) => dataPath("docs", `${id}.md`);

/** Newest first. */
export async function listDocs(): Promise<DocRecord[]> {
  const docs = await readJson<DocRecord[]>(docsIndex(), []);
  return docs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDoc(id: string): Promise<DocRecord | null> {
  return (await listDocs()).find((d) => d.id === id) ?? null;
}

export async function getDocBySlug(slug: string): Promise<DocRecord | null> {
  return (await listDocs()).find((d) => d.slug === slug) ?? null;
}

export async function readDocContent(id: string): Promise<string> {
  try {
    return await fs.readFile(docFile(id), "utf8");
  } catch {
    return "";
  }
}

export async function hasDocsInFolder(folderId: string): Promise<boolean> {
  return (await listDocs()).some((d) => d.folderId === folderId);
}

function mutate<T>(task: (docs: DocRecord[]) => Promise<T>): Promise<T> {
  return serialised(docsIndex(), async () => {
    const docs = await readJson<DocRecord[]>(docsIndex(), []);
    const result = await task(docs);
    await writeJson(docsIndex(), docs);
    return result;
  });
}

export interface CreateDocInput {
  content: string;
  folderId: string | null;
  /** Upload name, used for the title when the markdown has none. */
  filename?: string;
  title?: string;
  tags?: string[];
}

export function createDoc(input: CreateDocInput): Promise<DocRecord> {
  return mutate(async (docs) => {
    const parsed = parseMarkdown(input.content);
    const title =
      input.title?.trim() || parsed.title || (input.filename ? titleFromFilename(input.filename) : "Untitled");
    const now = new Date().toISOString();
    const doc: DocRecord = {
      id: randomUUID(),
      slug: uniqueSlug(slugify(title), (s) => docs.some((d) => d.slug === s), "doc"),
      title,
      folderId: input.folderId,
      tags: normaliseTags([...(input.tags ?? []), ...parsed.tags]),
      size: Buffer.byteLength(input.content),
      createdAt: now,
      updatedAt: now,
    };
    await writeFileAtomic(docFile(doc.id), input.content);
    docs.push(doc);
    await relinkMedia(input.content, doc.folderId);
    return doc;
  });
}

export interface UpdateDocInput {
  content?: string;
  title?: string;
  folderId?: string | null;
  tags?: string[];
}

/** The slug never changes on edit, so shared links keep working. */
export function updateDoc(id: string, patch: UpdateDocInput): Promise<DocRecord> {
  return mutate(async (docs) => {
    const doc = docs.find((d) => d.id === id);
    if (!doc) throw new CodedError("docs.notFound", 404);

    if (patch.content !== undefined) {
      await writeFileAtomic(docFile(id), patch.content);
      doc.size = Buffer.byteLength(patch.content);
      if (!patch.title?.trim()) doc.title = parseMarkdown(patch.content).title || doc.title;
    }
    if (patch.title?.trim()) doc.title = patch.title.trim();
    if (patch.folderId !== undefined) doc.folderId = patch.folderId;
    if (patch.tags) doc.tags = normaliseTags(patch.tags);
    doc.updatedAt = new Date().toISOString();

    if (patch.content !== undefined || patch.folderId !== undefined) {
      await relinkMedia(patch.content ?? (await readDocContent(id)), doc.folderId);
    }
    return doc;
  });
}

/** Deletes the doc and the images no other doc still points at. */
export function deleteDoc(id: string): Promise<void> {
  return mutate(async (docs) => {
    const i = docs.findIndex((d) => d.id === id);
    if (i < 0) throw new CodedError("docs.notFound", 404);
    const mine = referencedMedia(await readDocContent(id));
    docs.splice(i, 1);
    if (mine.length > 0) {
      const stillUsed = new Set<string>();
      for (const other of docs) for (const n of referencedMedia(await readDocContent(other.id))) stillUsed.add(n);
      await deleteMediaFiles(mine.filter((n) => !stillUsed.has(n)));
    }
    await fs.rm(docFile(id), { force: true });
  });
}
