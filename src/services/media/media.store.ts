import "server-only";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import { env } from "@/config/env";
import { CodedError } from "@/lib/apiError";
import { dataPath } from "@/lib/data-dir";
import { assertDemoRoom } from "@/lib/demo";
import { readJson, serialised, writeFileAtomic, writeJson } from "@/lib/json-store";
import { sanitizeSvg } from "@/lib/svg-sanitize";

export interface MediaRecord {
  /** File name on disk and in the URL: `<uuid>.<ext>`. */
  name: string;
  originalName: string;
  /** The folder whose access rules guard this image — that of the doc using it. */
  folderId: string | null;
  size: number;
  createdAt: string;
}

export const MEDIA_CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  svg: "image/svg+xml",
};

const MEDIA_NAME_RE = /^[0-9a-f-]{36}\.[a-z]+$/;

const mediaIndex = () => dataPath("media.json");
export const mediaFile = (name: string) => dataPath("media", name);

export function listMedia(): Promise<MediaRecord[]> {
  return readJson<MediaRecord[]>(mediaIndex(), []);
}

export async function getMedia(name: string): Promise<MediaRecord | null> {
  if (!MEDIA_NAME_RE.test(name)) return null;
  return (await listMedia()).find((m) => m.name === name) ?? null;
}

function mutate<T>(task: (media: MediaRecord[]) => T | Promise<T>): Promise<T> {
  return serialised(mediaIndex(), async () => {
    const media = await listMedia();
    const result = await task(media);
    await writeJson(mediaIndex(), media);
    return result;
  });
}

export async function saveMedia(file: File, folderId: string | null): Promise<MediaRecord> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!MEDIA_CONTENT_TYPES[ext]) throw new CodedError("media.unsupportedType", 400, { name: file.name });
  if (file.size > env.MAX_UPLOAD_MB * 1024 * 1024) {
    throw new CodedError("media.tooLarge", 413, { name: file.name, maxMb: env.MAX_UPLOAD_MB });
  }
  // Cleaning an SVG builds a DOM: a 500 KB file already exhausts the demo's heap.
  if (ext === "svg" && env.DEMO_MODE) throw new CodedError("demo.noSvg", 400);
  // An SVG can carry script; strip it before it ever reaches disk.
  const bytes =
    ext === "svg" ? Buffer.from(sanitizeSvg(await file.text()), "utf8") : Buffer.from(await file.arrayBuffer());
  const record: MediaRecord = {
    name: `${randomUUID()}.${ext}`,
    originalName: file.name.slice(0, 200),
    folderId,
    size: bytes.length,
    createdAt: new Date().toISOString(),
  };
  // Checked in the queue, so uploads running at once cannot pass the demo's limits together.
  return mutate(async (media) => {
    assertDemoRoom("media", media.length + 1);
    assertDemoRoom("mediaBytes", media.reduce((sum, m) => sum + m.size, 0) + bytes.length);
    await writeFileAtomic(mediaFile(record.name), bytes);
    media.push(record);
    return record;
  });
}

/** Every `/api/media/<name>` a markdown body points at. */
export function referencedMedia(content: string): string[] {
  const re = /\/api\/media\/([0-9a-f-]{36}\.[a-z]+)/g;
  return [...new Set([...content.matchAll(re)].map((m) => m[1]))];
}

/**
 * Re-homes the images a doc uses into the doc's folder, so they follow its
 * access rules after it is saved or moved.
 */
export async function relinkMedia(content: string, folderId: string | null): Promise<void> {
  const names = new Set(referencedMedia(content));
  if (names.size === 0) return;
  await mutate((media) => {
    for (const m of media) if (names.has(m.name)) m.folderId = folderId;
  });
}

export async function deleteMediaFiles(names: string[]): Promise<void> {
  const drop = new Set(names);
  if (drop.size === 0) return;
  await mutate((media) => {
    for (let i = media.length - 1; i >= 0; i--) if (drop.has(media[i].name)) media.splice(i, 1);
  });
  await Promise.all([...drop].map((n) => fs.rm(mediaFile(n), { force: true })));
}
