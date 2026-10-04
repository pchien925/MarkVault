import { describe, expect, it } from "vitest";
import { searchDocs } from "@/services/docs/search";
import type { DocRecord } from "@/services/docs/types";

function doc(id: string, title: string, tags: string[] = []): DocRecord {
  return { id, slug: id, title, folderId: null, tags, size: 0, createdAt: "", updatedAt: "" };
}

const entries = [
  { doc: doc("1", "Hướng dẫn cài đặt", ["setup"]), content: "Chạy lệnh npm install để cài đặt thư viện." },
  { doc: doc("2", "Ghi chú họp"), content: "Cuộc họp bàn về việc cài đặt máy chủ mới." },
  { doc: doc("3", "Khác"), content: "Không liên quan." },
];

describe("searchDocs", () => {
  it("matches without accents and ranks title hits first", () => {
    const hits = searchDocs(entries, "cai dat");
    expect(hits.map((h) => h.doc.id)).toEqual(["1", "2"]);
  });

  it("cuts the snippet from the original, accented text", () => {
    const [hit] = searchDocs(entries, "may chu");
    expect(hit.doc.id).toBe("2");
    expect(hit.snippet?.match).toBe("máy chủ");
    expect(hit.snippet?.before).toContain("cài đặt");
  });

  it("requires every word and searches tags", () => {
    expect(searchDocs(entries, "setup").map((h) => h.doc.id)).toEqual(["1"]);
    expect(searchDocs(entries, "họp không-có")).toEqual([]);
    expect(searchDocs(entries, "   ")).toEqual([]);
  });
});
