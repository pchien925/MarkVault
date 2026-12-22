import type { Definition, ImageReference, LinkReference, Root, Table } from "mdast";
import { visit } from "unist-util-visit";

/**
 * Guards against small documents that explode when rendered. Real ones never
 * get near these numbers, so nothing changes for them.
 */
const MAX_NESTING = 50;
const MAX_MARK_RUN = 200;
const MAX_PADDED_CELLS = 10_000;
const MAX_REPEATED_URL_CHARS = 100_000;

/** Quote and list markers opening a line: `> - 1. `. */
const LINE_MARKERS = /^(?:[ \t]*(?:>|[-+*](?=[ \t])|\d{1,9}[.)](?=[ \t])))+/gm;
const MARKER = /[ \t]*(?:>|[-+*]|\d{1,9}[.)])/g;

/** Drops nesting beyond any real use; the parser's cost grows steeply with depth. Runs before parsing. */
export function limitNesting(markdown: string): string {
  return markdown
    .replace(LINE_MARKERS, (markers) => {
      const all = markers.match(MARKER) ?? [];
      return all.length > MAX_NESTING ? all.slice(0, MAX_NESTING).join("") : markers;
    })
    .replace(/\*{201,}|_{201,}|~{201,}/g, (run) => run.slice(0, MAX_MARK_RUN));
}

/**
 * Rendering pads each table row to the header's width and copies a link's
 * target into every reference to it, so a few KB can become many MB. Past a
 * limit, rows stay short and the references are shown as plain text.
 */
export function remarkLimits() {
  return (tree: Root) => {
    let padded = 0;
    visit(tree, "table", (table: Table) => {
      const width = table.align?.length ?? 0;
      for (const row of table.children) padded += Math.max(0, width - row.children.length);
      if (padded > MAX_PADDED_CELLS) table.align = undefined;
    });

    const uses = new Map<string, number>();
    visit(tree, ["linkReference", "imageReference"], (node) => {
      const id = (node as LinkReference | ImageReference).identifier;
      uses.set(id, (uses.get(id) ?? 0) + 1);
    });
    let repeated = 0;
    visit(tree, "definition", (node: Definition, index, parent) => {
      repeated += (uses.get(node.identifier) ?? 0) * (node.url.length + (node.title?.length ?? 0));
      if (repeated <= MAX_REPEATED_URL_CHARS || !parent || index === undefined) return;
      parent.children.splice(index, 1);
      return index;
    });
  };
}
