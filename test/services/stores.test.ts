import { promises as fs } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { dataPath } from "@/lib/data-dir";
import { bulkUpdateDocs, createDoc, deleteDoc, getDoc, listDocs, readDocContent, updateDoc } from "@/services/docs/docs.store";
import {
  createFolder,
  deleteFolder,
  findFolderByPath,
  listFolders,
  toFolderViews,
  updateFolder,
} from "@/services/folders/folders.store";
import { verifyPassword } from "@/services/folders/password";
import { listMedia, saveMedia } from "@/services/media/media.store";
import { deleteTagEverywhere, listTagViews, renameTagEverywhere } from "@/services/tags/tags.service";
import { createTag, listTags } from "@/services/tags/tags.store";
import { resetDataDir } from "../helpers";

beforeEach(resetDataDir);

describe("data files", () => {
  // POSIX modes are not enforced on Windows.
  it.skipIf(process.platform === "win32")("are readable by the owner only", async () => {
    await createDoc({ content: "# riêng tư", folderId: null });
    expect((await fs.stat(dataPath("docs.json"))).mode & 0o777).toBe(0o600);
    expect((await fs.stat(dataPath("docs"))).mode & 0o777).toBe(0o700);
  });
});

describe("folders store", () => {
  it("creates nested folders, finds them by path and hashes the password", async () => {
    const work = await createFolder({ name: "Công việc", parentId: null, access: "private", password: "s3cret" });
    const notes = await createFolder({ name: "Ghi chú", parentId: work.id, access: "inherit" });
    expect(work.slug).toBe("cong-viec");
    expect(work.password).not.toBeNull();
    expect(JSON.stringify(work)).not.toContain("s3cret");
    expect(await verifyPassword("s3cret", work.password!)).toBe(true);
    expect(await verifyPassword("wrong", work.password!)).toBe(false);
    expect(findFolderByPath(await listFolders(), ["cong-viec", "ghi-chu"])?.id).toBe(notes.id);
  });

  it("refuses a private folder without password, duplicate names and cycles", async () => {
    await expect(createFolder({ name: "X", parentId: null, access: "private" })).rejects.toMatchObject({
      code: "folders.passwordRequired",
    });
    const a = await createFolder({ name: "A", parentId: null, access: "public" });
    await expect(createFolder({ name: "a", parentId: null, access: "public" })).rejects.toMatchObject({
      code: "folders.nameExists",
    });
    const b = await createFolder({ name: "B", parentId: a.id, access: "inherit" });
    await expect(updateFolder(a.id, { parentId: b.id })).rejects.toMatchObject({ code: "folders.cycle" });
  });

  it("bumps passwordVersion when the password changes", async () => {
    const f = await createFolder({ name: "P", parentId: null, access: "private", password: "one" });
    const updated = await updateFolder(f.id, { password: "two" });
    expect(updated.passwordVersion).toBe(f.passwordVersion + 1);
  });

  it("only deletes empty folders", async () => {
    const f = await createFolder({ name: "F", parentId: null, access: "public" });
    await expect(deleteFolder(f.id, async () => true)).rejects.toMatchObject({ code: "folders.notEmpty" });
    await deleteFolder(f.id, async () => false);
    expect(await listFolders()).toHaveLength(0);
  });

  it("hides what is inside a locked folder from views", async () => {
    const priv = await createFolder({ name: "Priv", parentId: null, access: "private", password: "pw" });
    await createFolder({ name: "Inner", parentId: priv.id, access: "inherit" });
    const open = await createFolder({ name: "Open", parentId: priv.id, access: "public" });
    const views = toFolderViews(await listFolders(), { isAdmin: false, grants: [] });
    expect(views.map((v) => v.path)).toEqual(["priv", "priv/open"]);
    expect(views.find((v) => v.id === priv.id)?.locked).toBe(true);
    expect(views.find((v) => v.id === open.id)?.locked).toBe(false);
    expect(JSON.stringify(views)).not.toContain('"hash"');
  });
});

describe("docs store", () => {
  it("takes the title from frontmatter, then the first heading, then the file name", async () => {
    const a = await createDoc({ content: "---\ntitle: Từ frontmatter\ntags: [a, B]\n---\n# H", folderId: null });
    const b = await createDoc({ content: "intro\n\n# Tiêu đề chính\n", folderId: null });
    const c = await createDoc({ content: "no heading", folderId: null, filename: "My notes.md" });
    expect(a).toMatchObject({ title: "Từ frontmatter", slug: "tu-frontmatter", tags: ["a", "b"] });
    expect(b.title).toBe("Tiêu đề chính");
    expect(c.title).toBe("My notes");
  });

  it("keeps slugs unique and stable across edits", async () => {
    const one = await createDoc({ content: "# Same", folderId: null });
    const two = await createDoc({ content: "# Same", folderId: null });
    expect(two.slug).toBe("same-2");
    const edited = await updateDoc(one.id, { content: "# Renamed" });
    expect(edited).toMatchObject({ title: "Renamed", slug: "same" });
    expect(await readDocContent(one.id)).toBe("# Renamed");
  });

  it("moves referenced images with the doc and deletes unshared ones with it", async () => {
    const folder = await createFolder({ name: "P", parentId: null, access: "private", password: "pw" });
    const img = await saveMedia(new File([new Uint8Array([1, 2, 3])], "pic.png"), null);
    const doc = await createDoc({ content: `![x](/api/media/${img.name})`, folderId: null });
    await updateDoc(doc.id, { folderId: folder.id });
    expect((await listMedia())[0].folderId).toBe(folder.id);

    await deleteDoc(doc.id);
    expect(await getDoc(doc.id)).toBeNull();
    expect(await listMedia()).toHaveLength(0);
    await expect(fs.stat(dataPath("media", img.name))).rejects.toThrow();
    expect(await listDocs()).toHaveLength(0);
  });

  it("bulk-updates tags and folders in one go", async () => {
    const folder = await createFolder({ name: "Đích", parentId: null, access: "public" });
    const img = await saveMedia(new File([new Uint8Array([1, 2, 3])], "pic.png"), null);
    const a = await createDoc({ content: `![x](/api/media/${img.name})`, folderId: null, tags: ["cũ", "chung"] });
    const b = await createDoc({ content: "# B", folderId: null, tags: ["chung"] });

    const moved = await bulkUpdateDocs([a.id, b.id], { folderId: folder.id, tags: { mode: "add", values: ["Mới", "chung"] } });
    expect(moved.map((d) => d.folderId)).toEqual([folder.id, folder.id]);
    expect((await getDoc(a.id))!.tags).toEqual(["cũ", "chung", "mới"]);
    expect((await getDoc(b.id))!.tags).toEqual(["chung", "mới"]);
    expect((await listMedia())[0].folderId).toBe(folder.id);

    await bulkUpdateDocs([a.id, b.id], { tags: { mode: "remove", values: ["CHUNG"] } });
    expect((await getDoc(a.id))!.tags).toEqual(["cũ", "mới"]);
    await bulkUpdateDocs([b.id], { tags: { mode: "replace", values: [] } });
    expect((await getDoc(b.id))!.tags).toEqual([]);
    expect((await getDoc(b.id))!.folderId).toBe(folder.id);
  });

  it("changes nothing when one id in a bulk update is unknown", async () => {
    const a = await createDoc({ content: "# A", folderId: null });
    await expect(bulkUpdateDocs([a.id, "nope"], { tags: { mode: "add", values: ["x"] } })).rejects.toMatchObject({
      code: "docs.notFound",
    });
    expect((await getDoc(a.id))!.tags).toEqual([]);
  });

  it("rejects unsupported image types", async () => {
    await expect(saveMedia(new File(["x"], "evil.html"), null)).rejects.toMatchObject({
      code: "media.unsupportedType",
    });
  });
});

describe("tags", () => {
  it("registers tags that arrive on docs, including frontmatter ones", async () => {
    await createDoc({ content: "---\ntags: [Front]\n---\n# A", folderId: null, tags: ["Tay"] });
    const b = await createDoc({ content: "# B", folderId: null });
    await updateDoc(b.id, { tags: ["sửa"] });
    await bulkUpdateDocs([b.id], { tags: { mode: "add", values: ["gom"] } });
    expect((await listTags()).map((t) => t.name)).toEqual(["front", "gom", "sửa", "tay"]);
  });

  it("refuses duplicate names, case-insensitively", async () => {
    expect((await createTag("  Mới ")).name).toBe("mới");
    await expect(createTag("MỚI")).rejects.toMatchObject({ code: "tags.nameExists" });
  });

  it("counts docs per tag, seeding tags written before the registry", async () => {
    await createDoc({ content: "# A", folderId: null, tags: ["x", "y"] });
    await createDoc({ content: "# B", folderId: null, tags: ["x"] });
    await fs.rm(dataPath("tags.json"));
    await createTag("rỗng");
    expect(await listTagViews()).toEqual([
      { name: "rỗng", count: 0 },
      { name: "x", count: 2 },
      { name: "y", count: 1 },
    ]);
  });

  it("renames a tag on every doc, merging with one it already has", async () => {
    const a = await createDoc({ content: "# A", folderId: null, tags: ["cũ", "khác"] });
    const b = await createDoc({ content: "# B", folderId: null, tags: ["cũ", "mới"] });
    await deleteTagEverywhere("mới");
    await createDoc({ content: "# C", folderId: null, tags: ["mới"] });
    await expect(renameTagEverywhere("cũ", "Mới")).rejects.toMatchObject({ code: "tags.nameExists" });
    await deleteTagEverywhere("mới");

    await renameTagEverywhere("cũ", "Mới");
    expect((await getDoc(a.id))!.tags).toEqual(["mới", "khác"]);
    expect((await getDoc(b.id))!.tags).toEqual(["mới"]);
    await expect(renameTagEverywhere("cũ", "z")).rejects.toMatchObject({ code: "tags.notFound" });
  });

  it("deleting a tag strips it from every doc", async () => {
    const a = await createDoc({ content: "# A", folderId: null, tags: ["bỏ", "giữ"] });
    await deleteTagEverywhere("BỎ");
    expect((await getDoc(a.id))!.tags).toEqual(["giữ"]);
    expect((await listTags()).map((t) => t.name)).toEqual(["giữ"]);
  });
});
