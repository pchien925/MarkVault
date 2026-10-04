import GithubSlugger from "github-slugger";

export interface Heading {
  depth: number;
  text: string;
  id: string;
}

/** Markdown inline syntax → the plain text `rehype-slug` would see. */
function plainText(inline: string): string {
  return inline
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__|\*|_|~~)(.+?)\1/g, "$2")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+#+\s*$/, "")
    .trim();
}

/**
 * `##`–`####` headings for the table of contents, with the same ids
 * `rehype-slug` gives them (both use github-slugger, in document order —
 * `#` headings are counted too so duplicate suffixes line up).
 */
export function extractHeadings(markdown: string): Heading[] {
  const slugger = new GithubSlugger();
  const headings: Heading[] = [];
  let fence: string | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      if (fence === null) fence = fenceMatch[1][0];
      else if (fenceMatch[1][0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    const m = /^\s{0,3}(#{1,6})\s+(.+)$/.exec(line);
    if (!m) continue;
    const text = plainText(m[2]);
    if (!text) continue;
    const id = slugger.slug(text);
    const depth = m[1].length;
    if (depth >= 2 && depth <= 4) headings.push({ depth, text, id });
  }
  return headings;
}
