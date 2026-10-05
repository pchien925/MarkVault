import { describe, expect, it } from "vitest";
import { prevNext, siblings } from "@/services/docs/order";
import type { DocRecord } from "@/services/docs/types";

function doc(id: string, title: string, folderId: string | null = "f1"): DocRecord {
  return { id, slug: id, title, folderId, tags: [], size: 0, createdAt: "", updatedAt: "" };
}

const docs = [
  doc("c", "Bài 10"),
  doc("a", "Bài 2"),
  doc("x", "Bài 3", "f2"),
  doc("b", "bài 5"),
  doc("r1", "Gốc B", null),
  doc("r2", "Gốc A", null),
];

describe("siblings", () => {
  it("keeps one folder in natural, case-insensitive title order", () => {
    expect(siblings(docs, "f1").map((d) => d.id)).toEqual(["a", "b", "c"]);
  });

  it("treats null as the docs outside any folder", () => {
    expect(siblings(docs, null).map((d) => d.id)).toEqual(["r2", "r1"]);
  });
});

describe("prevNext", () => {
  it("returns both neighbours in the middle", () => {
    const { prev, next } = prevNext(docs, docs[3]);
    expect(prev?.id).toBe("a");
    expect(next?.id).toBe("c");
  });

  it("has no prev for the first and no next for the last", () => {
    expect(prevNext(docs, docs[1]).prev).toBeUndefined();
    expect(prevNext(docs, docs[0]).next).toBeUndefined();
  });

  it("is empty for a doc alone in its folder", () => {
    expect(prevNext(docs, docs[2])).toEqual({ prev: undefined, next: undefined });
  });
});
