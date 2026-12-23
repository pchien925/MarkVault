import { foldDiacritics } from "@/lib/slug";
import type { DocRecord, SearchHit } from "./types";

const SNIPPET_RADIUS = 60;

/**
 * Lowercased, accent-folded text plus, for each of its characters, the index
 * in the original — folding drops combining marks, so offsets shift and the
 * snippet has to be cut from the original text.
 */
function foldWithMap(text: string): { folded: string; map: number[] } {
  let folded = "";
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const piece = foldDiacritics(text[i]).toLowerCase();
    for (const ch of piece) {
      folded += ch;
      map.push(i);
    }
  }
  return { folded, map };
}

function makeSnippet(content: string, query: string): SearchHit["snippet"] {
  const { folded, map } = foldWithMap(content);
  const at = folded.indexOf(query);
  if (at < 0) return null;
  const start = map[at];
  const end = map[at + query.length - 1] + 1;
  const from = Math.max(0, start - SNIPPET_RADIUS);
  const to = Math.min(content.length, end + SNIPPET_RADIUS);
  const clean = (s: string) => s.replace(/\s+/g, " ");
  return {
    before: (from > 0 ? "…" : "") + clean(content.slice(from, start)).trimStart(),
    match: content.slice(start, end),
    after: clean(content.slice(end, to)).trimEnd() + (to < content.length ? "…" : ""),
  };
}

/**
 * Accent- and case-insensitive search over title, tags and body. Every word
 * of the query has to appear somewhere; title hits rank above body hits.
 * Plain in-memory scanning is plenty for a personal collection; `read` is
 * called for one doc at a time, so the bodies are never all in memory at once.
 */
export async function searchDocs(
  docs: DocRecord[],
  rawQuery: string,
  read: (id: string) => Promise<string>,
  limit = 30,
): Promise<SearchHit[]> {
  const query = foldDiacritics(rawQuery).toLowerCase().trim().replace(/\s+/g, " ");
  if (!query) return [];
  const words = query.split(" ");

  const scored: { hit: SearchHit; score: number }[] = [];
  for (const doc of docs) {
    const content = await read(doc.id);
    const title = foldDiacritics(doc.title).toLowerCase();
    const tags = doc.tags.join(" ");
    const body = foldDiacritics(content).toLowerCase();
    const haystack = `${title} ${tags} ${body}`;
    if (!words.every((w) => haystack.includes(w))) continue;

    let score = 0;
    if (title.includes(query)) score += 100;
    score += words.filter((w) => title.includes(w)).length * 10;
    score += words.filter((w) => tags.includes(w)).length * 5;
    if (body.includes(query)) score += 3;

    const snippet = makeSnippet(content, query) ?? makeSnippet(content, words[0]);
    scored.push({ hit: { doc, snippet }, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || b.hit.doc.updatedAt.localeCompare(a.hit.doc.updatedAt))
    .slice(0, limit)
    .map((s) => s.hit);
}
