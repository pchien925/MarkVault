import type { Blockquote, Root } from "mdast";
import { visit } from "unist-util-visit";

export const CALLOUT_TYPES = ["note", "tip", "important", "warning", "caution"] as const;
export type CalloutType = (typeof CALLOUT_TYPES)[number];

const MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\r?\n)?/i;

/**
 * GitHub-style alerts: a blockquote starting with `[!NOTE]` (or TIP, IMPORTANT,
 * WARNING, CAUTION) loses the marker and gets `data-callout="<type>"`, which
 * `MarkdownView` renders as a coloured box.
 */
export function remarkCallouts() {
  return (tree: Root) => {
    visit(tree, "blockquote", (node: Blockquote) => {
      const first = node.children[0];
      if (first?.type !== "paragraph") return;
      const text = first.children[0];
      if (text?.type !== "text") return;
      const match = MARKER.exec(text.value);
      if (!match) return;

      text.value = text.value.slice(match[0].length);
      if (!text.value) {
        first.children.shift();
        // `[!NOTE]` followed by a hard break (trailing spaces / backslash).
        if (first.children[0]?.type === "break") first.children.shift();
      }
      if (first.children.length === 0) node.children.shift();

      node.data = { ...node.data, hProperties: { dataCallout: match[1].toLowerCase() } };
    });
  };
}
