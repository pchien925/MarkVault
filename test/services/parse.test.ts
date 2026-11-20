import { afterEach, describe, expect, it } from "vitest";
import { parseMarkdown } from "@/services/docs/parse";

const flag = globalThis as { __mvPwned?: boolean };

afterEach(() => {
  delete flag.__mvPwned;
});

describe("parseMarkdown frontmatter", () => {
  it.each(["js", "javascript"])("never runs ---%s frontmatter", (lang) => {
    const content = `---${lang}\n{ title: (globalThis.__mvPwned = true, "pwned") }\n---\n# Real title\n\nBody`;
    const parsed = parseMarkdown(content);
    expect(flag.__mvPwned).toBeUndefined();
    expect(parsed.title).toBe("Real title");
    expect(parsed.body).not.toContain("__mvPwned");
    expect(parsed.body).toContain("Body");
  });

  it("still reads YAML frontmatter", () => {
    const parsed = parseMarkdown("---\ntitle: From YAML\ntags: [a, B]\n---\n# Heading\n");
    expect(parsed.title).toBe("From YAML");
    expect(parsed.tags).toEqual(["a", "b"]);
    expect(parsed.body).not.toContain("title:");
  });
});
