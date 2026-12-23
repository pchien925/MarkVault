import { afterEach, describe, expect, it } from "vitest";
import { parseMarkdown, titleFromFilename } from "@/services/docs/parse";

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

describe("parseMarkdown limits", () => {
  it("ignores nested tags, which YAML aliases can blow up from a few bytes", () => {
    const content = "---\na: &a [x, x, x]\nb: &b [*a, *a, *a]\ntags: [ok, 2024, *b, {k: v}, null]\n---\n";
    expect(parseMarkdown(content).tags).toEqual(["ok", "2024"]);
  });

  it("clips titles and tags to what the API accepts", () => {
    const long = "x".repeat(5000);
    expect(parseMarkdown(`---\ntags: [${long}]\n---\n# ${long}`)).toMatchObject({
      title: "x".repeat(200),
      tags: ["x".repeat(40)],
    });
    expect(parseMarkdown(`---\ntitle: ${long}\n---\n`).title).toHaveLength(200);
    expect(titleFromFilename(`${long}.md`)).toHaveLength(200);
  });

  it("reads a heading with a long run of spaces quickly", () => {
    const started = performance.now();
    expect(parseMarkdown(`# x${" ".repeat(1200)}y`).title).toMatch(/^x/);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("drops a heading's closing hashes", () => {
    expect(parseMarkdown("# Tiêu đề ##  \r\nBody").title).toBe("Tiêu đề");
  });
});
