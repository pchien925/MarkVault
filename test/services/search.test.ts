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

const search = (query: string) =>
  searchDocs(entries.map((e) => e.doc), query, async (id) => entries.find((e) => e.doc.id === id)!.content);

describe("searchDocs", () => {
  it("holds one body in memory at a time", async () => {
    let open = 0;
    let most = 0;
    await searchDocs(entries.map((e) => e.doc), "cai dat", async () => {
      most = Math.max(most, ++open);
      await new Promise((r) => setTimeout(r, 1));
      open--;
      return "cài đặt";
    });
    expect(most).toBe(1);
  });

  it("matches without accents and ranks title hits first", async () => {
    const hits = await search("cai dat");
    expect(hits.map((h) => h.doc.id)).toEqual(["1", "2"]);
  });

  it("cuts the snippet from the original, accented text", async () => {
    const [hit] = await search("may chu");
    expect(hit.doc.id).toBe("2");
    expect(hit.snippet?.match).toBe("máy chủ");
    expect(hit.snippet?.before).toContain("cài đặt");
  });

  it("requires every word and searches tags", async () => {
    expect((await search("setup")).map((h) => h.doc.id)).toEqual(["1"]);
    expect(await search("họp không-có")).toEqual([]);
    expect(await search("   ")).toEqual([]);
  });
});
