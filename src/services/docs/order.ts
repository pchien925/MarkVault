import type { DocRecord } from "./types";

const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });

/** Reading order inside a folder: natural title order, so "Bài 2" comes before "Bài 10". */
export function compareTitles(a: DocRecord, b: DocRecord): number {
  return collator.compare(a.title, b.title) || a.id.localeCompare(b.id);
}

/** Docs sharing `folderId` (null = docs outside any folder), in reading order. */
export function siblings(docs: DocRecord[], folderId: string | null): DocRecord[] {
  return docs.filter((d) => d.folderId === folderId).sort(compareTitles);
}

/** Neighbours of `doc` among its readable siblings. */
export function prevNext(docs: DocRecord[], doc: DocRecord): { prev?: DocRecord; next?: DocRecord } {
  const list = siblings(docs, doc.folderId);
  const i = list.findIndex((d) => d.id === doc.id);
  if (i === -1) return {};
  return { prev: list[i - 1], next: list[i + 1] };
}
