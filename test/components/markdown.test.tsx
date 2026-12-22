import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarkdownView } from "@/components/markdown/MarkdownView";

const md = (content: string) => render(<MarkdownView content={content} />).container;

describe("callouts", () => {
  it("renders > [!WARNING] as a coloured box without the marker", () => {
    const el = md("> [!WARNING]\n> Cẩn thận nhé");
    const box = el.querySelector(".callout-warning");
    expect(box).not.toBeNull();
    expect(box?.textContent).toContain("Cảnh báo");
    expect(box?.textContent).toContain("Cẩn thận nhé");
    expect(box?.textContent).not.toContain("[!WARNING]");
    expect(el.querySelector("blockquote")).toBeNull();
  });
  it("accepts text on the marker line and any case", () => {
    const box = md("> [!tip] Dùng phím tắt").querySelector(".callout-tip");
    expect(box?.textContent).toContain("Dùng phím tắt");
  });
  it("leaves ordinary quotes alone", () => {
    const el = md("> Chỉ là trích dẫn");
    expect(el.querySelector("blockquote")?.textContent).toContain("Chỉ là trích dẫn");
    expect(el.querySelector(".callout")).toBeNull();
  });
});

describe("code blocks", () => {
  it("shows the language and a copy button", () => {
    const el = md("```ts\nconst a = 1;\n```");
    expect(el.querySelector(".code-lang")?.textContent).toBe("ts");
    expect(screen.getByRole("button", { name: "Sao chép code" })).toBeTruthy();
    expect(el.querySelector("pre code")?.textContent).toContain("const a = 1;");
  });
  it("has no label without a language", () => {
    expect(md("```\nplain\n```").querySelector(".code-lang")).toBeNull();
  });
});

describe("documents built to blow up when rendered", () => {
  it("pads short rows of an ordinary table", () => {
    expect(md("| a | b |\n|---|---|\n| 1 |").querySelectorAll("td")).toHaveLength(2);
  });
  it("does not pad thousands of missing cells", () => {
    const table = `${"|a".repeat(200)}|\n${"|-".repeat(200)}|\n${"|x|\n".repeat(200)}`;
    expect(md(table).querySelectorAll("td")).toHaveLength(200);
  });
  it("does not repeat a huge link target for every reference", () => {
    const el = md(`[a]: /${"u".repeat(5000)}\n\n${"[a] ".repeat(100)}`);
    expect(el.innerHTML.length).toBeLessThan(200_000);
    expect(el.textContent).toContain("[a]");
  });
  it("keeps ordinary reference links", () => {
    expect(md("[a]: /x\n\n[a] [a]").querySelectorAll('a[href="/x"]')).toHaveLength(2);
  });
  it.each([
    ["quotes", ">".repeat(200) + " end", "blockquote"],
    ["lists", "+ ".repeat(200) + "end", "li"],
    ["emphasis", "*".repeat(1000) + "end" + "*".repeat(1000), "strong"],
  ])("caps nested %s without losing the text", (_name, content, tag) => {
    const el = md(content);
    expect(el.querySelectorAll(tag).length).toBeLessThanOrEqual(100);
    expect(el.textContent).toContain("end");
  });
});
