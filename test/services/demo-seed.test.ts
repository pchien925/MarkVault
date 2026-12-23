// @vitest-environment node
import { promises as fs } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/config/env";
import { DEMO_FOLDER_PASSWORD, resetDemoData } from "@/services/demo/seed";
import { createDoc, listDocs, readDocContent } from "@/services/docs/docs.store";
import { listFolders } from "@/services/folders/folders.store";
import { verifyPassword } from "@/services/folders/password";
import { listShares } from "@/services/shares/shares.store";
import { register } from "@/instrumentation";
import { resetDataDir } from "../helpers";

beforeEach(async () => {
  await resetDataDir();
  env.DEMO_MODE = true;
});
afterEach(() => {
  env.DEMO_MODE = false;
});

describe("resetDemoData", () => {
  it("seeds folders, docs and a live share link", async () => {
    await resetDemoData();
    const docs = await listDocs();
    expect(docs.map((d) => d.slug).sort()).toEqual(["bao-mat", "bat-dau-tu-day", "cu-phap-markdown", "ghi-chu-rieng", "kien-truc"]);
    const locked = (await listFolders()).find((f) => f.access === "private");
    expect(await verifyPassword(DEMO_FOLDER_PASSWORD, locked!.password!)).toBe(true);
    expect((await listShares()).map((s) => s.status)).toEqual(["active"]);
  });

  it("only links to docs that exist, and shows the real folder password", async () => {
    await resetDemoData();
    const docs = await listDocs();
    const start = await readDocContent(docs.find((d) => d.slug === "bat-dau-tu-day")!.id);
    const linked = [...start.matchAll(/\(\/d\/([^)]+)\)/g)].map((m) => m[1]);
    expect(linked.length).toBeGreaterThan(0);
    for (const slug of linked) expect(docs.some((d) => d.slug === slug)).toBe(true);
    expect(start).toContain(DEMO_FOLDER_PASSWORD);
  });

  it("drops what visitors added", async () => {
    await resetDemoData();
    await createDoc({ content: "# Khách viết", folderId: null });
    await resetDemoData();
    expect((await listDocs()).some((d) => d.title === "Khách viết")).toBe(false);
    expect(await listDocs()).toHaveLength(5);
  });

  it("refuses to wipe data it did not create", async () => {
    await createDoc({ content: "# Tài liệu thật", folderId: null });
    await expect(resetDemoData()).rejects.toThrow(/refuses to wipe/);
    expect((await listDocs()).map((d) => d.title)).toEqual(["Tài liệu thật"]);
    await expect(fs.access(path.join(process.env.DATA_DIR!, ".markvault-demo"))).rejects.toThrow();
  });
});

describe("server start", () => {
  beforeEach(() => vi.stubEnv("NEXT_RUNTIME", "nodejs"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("exits when the reset fails, so systemd tries again", async () => {
    await createDoc({ content: "# Tài liệu thật", folderId: null });
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await register();
    expect(exit).toHaveBeenCalledWith(1);
    expect(String(logged.mock.calls[0])).toMatch(/refuses to wipe/);
  });

  it("never touches the data of a normal site", async () => {
    env.DEMO_MODE = false;
    await createDoc({ content: "# Tài liệu thật", folderId: null });
    await register();
    expect((await listDocs()).map((d) => d.title)).toEqual(["Tài liệu thật"]);
  });
});
