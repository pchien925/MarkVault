import matter from "gray-matter";

/** Same limits as the API schema (`schema.ts`); a file's own title and tags do not go through it. */
const MAX_TITLE = 200;
const MAX_TAG = 40;

export interface ParsedMarkdown {
  /** Frontmatter `title`, else the first `# heading`, else null. */
  title: string | null;
  tags: string[];
  /** The markdown without its frontmatter — what gets rendered. */
  body: string;
}

function toTags(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  // Only plain values: YAML aliases let a few bytes describe a nested list whose text is gigabytes long.
  return normaliseTags(raw.filter((t) => t !== null && typeof t !== "object").map(String));
}

/**
 * gray-matter `eval`s `---js` / `---javascript` frontmatter, which would run
 * an uploaded file's code on the server on every view. Read it as empty
 * instead. Both keys: gray-matter looks up the name as written before its alias.
 */
const noScript = { parse: () => ({}) };
const MATTER_OPTIONS = { engines: { js: noScript, javascript: noScript } };

export function normaliseTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase().slice(0, MAX_TAG).trim()).filter(Boolean))].slice(0, 20);
}

/** The first `# heading`. Closing hashes go by hand: one regex for all of it takes seconds on a long run of spaces. */
function firstHeading(body: string): string | null {
  let text = /^#[ \t]+(\S.*)$/m.exec(body)?.[1].trimEnd() ?? "";
  while (text.endsWith("#")) text = text.slice(0, -1);
  return text.trim() || null;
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
  const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : firstHeading(body);
  return { title: title?.slice(0, MAX_TITLE).trim() ?? null, tags: toTags(data.tags), body };
}

/** `notes/My File.md` → `My File`. */
export function titleFromFilename(filename: string): string {
  return filename.replace(/^.*[\/]/, "").replace(/\.(md|markdown|txt)$/i, "").trim().slice(0, MAX_TITLE) || "Untitled";
}
