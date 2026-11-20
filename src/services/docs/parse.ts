import matter from "gray-matter";

export interface ParsedMarkdown {
  /** Frontmatter `title`, else the first `# heading`, else null. */
  title: string | null;
  tags: string[];
  /** The markdown without its frontmatter — what gets rendered. */
  body: string;
}

function toTags(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return normaliseTags(raw.map(String));
}

/**
 * gray-matter `eval`s `---js` / `---javascript` frontmatter, which would run
 * an uploaded file's code on the server on every view. Read it as empty
 * instead. Both keys: gray-matter looks up the name as written before its alias.
 */
const noScript = { parse: () => ({}) };
const MATTER_OPTIONS = { engines: { js: noScript, javascript: noScript } };

export function normaliseTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20);
}

export function parseMarkdown(content: string): ParsedMarkdown {
  let data: Record<string, unknown> = {};
  let body = content;
  try {
    const parsed = matter(content, MATTER_OPTIONS);
    data = parsed.data;
    body = parsed.content;
  } catch {
    // Broken frontmatter: render the file as-is rather than refusing it.
  }
  const heading = /^#\s+(.+?)\s*#*\s*$/m.exec(body)?.[1] ?? null;
  const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : heading;
  return { title, tags: toTags(data.tags), body };
}

/** `notes/My File.md` → `My File`. */
export function titleFromFilename(filename: string): string {
  return filename.replace(/^.*[\/]/, "").replace(/\.(md|markdown|txt)$/i, "").trim() || "Untitled";
}
