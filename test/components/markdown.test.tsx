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
