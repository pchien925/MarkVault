import { describe, expect, it } from "vitest";
import { formatRelative, readingMinutes } from "@/lib/reading";

const words = (n: number) => Array.from({ length: n }, () => "chữ").join(" ");

describe("readingMinutes", () => {
  it("is at least one minute", () => expect(readingMinutes("")).toBe(1));
  it("reads ~220 words a minute", () => expect(readingMinutes(words(1320))).toBe(6));
  it("weighs code at a third of prose", () => {
    const code = "```ts\n" + words(660) + "\n```";
    expect(readingMinutes(`${words(440)}\n\n${code}`)).toBe(3);
  });
  it("ignores link and image URLs", () => {
    expect(readingMinutes(`[nhãn](https://a.b/c d e f) ![ảnh](x.png)`)).toBe(1);
  });
});

describe("formatRelative", () => {
  const now = new Date("2026-10-05T12:00:00Z");
  const ago = (s: number) => new Date(now.getTime() - s * 1000).toISOString();
  it("just now", () => expect(formatRelative(ago(10), now)).toBe("vừa xong"));
  it("minutes", () => expect(formatRelative(ago(5 * 60), now)).toBe("5 phút trước"));
  it("yesterday", () => expect(formatRelative(ago(26 * 3600), now)).toBe("hôm qua"));
  it("days", () => expect(formatRelative(ago(3 * 86400), now)).toBe("3 ngày trước"));
  it("months", () => expect(formatRelative(ago(70 * 86400), now)).toBe("2 tháng trước"));
});
