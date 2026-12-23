import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { dataDir, dataPath } from "@/lib/data-dir";
import { createDoc } from "../docs/docs.store";
import { createFolder } from "../folders/folders.store";
import { createShare } from "../shares/shares.store";

/** Written into a data dir the demo created; only a dir holding it may be wiped. */
const MARKER = ".markvault-demo";

/** Printed in `demo/bat-dau.md`; not a secret. */
export const DEMO_FOLDER_PASSWORD = "demo1234";

const SHARE_DAYS = 7;

async function wipeDemoData(): Promise<void> {
  const dir = dataDir();
  const entries = await fs.readdir(dir).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") return [] as string[];
    throw err;
  });
  if (entries.length > 0 && !entries.includes(MARKER)) {
    throw new Error(`DEMO_MODE refuses to wipe ${dir}: it holds data the demo did not create. Point DATA_DIR at an empty folder.`);
  }
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  // The marker goes in first and is never removed, so a crash half way cannot lock the demo out.
  await fs.writeFile(dataPath(MARKER), "");
  await Promise.all(entries.filter((e) => e !== MARKER).map((e) => fs.rm(path.join(dir, e), { recursive: true, force: true })));
}

/**
 * Replaces everything in DATA_DIR with the sample library. Runs before the server takes requests.
 * `turbopackIgnore`: without it the build copies the whole repo into the standalone package;
 * `build.sh` ships `demo/` itself.
 */
export async function resetDemoData(contentDir = path.join(/* turbopackIgnore: true */ process.cwd(), "demo")): Promise<void> {
  await wipeDemoData();
  const add = async (file: string, folderId: string | null) =>
    createDoc({ content: await fs.readFile(path.join(contentDir, file), "utf8"), filename: file, folderId });

  const guide = await createFolder({ name: "Hướng dẫn", parentId: null, access: "public" });
  const project = await createFolder({ name: "Về dự án", parentId: null, access: "public" });
  const locked = await createFolder({ name: "Riêng tư", parentId: null, access: "private", password: DEMO_FOLDER_PASSWORD });

  const secret = await add("ghi-chu-rieng.md", locked.id);
  await add("cu-phap-markdown.md", guide.id);
  await add("bao-mat.md", project.id);
  await add("kien-truc.md", project.id);
  // Last, so it tops the "recently updated" list.
  await add("bat-dau.md", null);

  await createShare({
    kind: "doc",
    targetId: secret.id,
    expiresAt: new Date(Date.now() + SHARE_DAYS * 86_400_000).toISOString(),
    maxViews: null,
    label: "Link mẫu",
  });
}

/**
 * Resets the demo at server start. A failure ends the process: Next would keep
 * it running and answer 500 to everything, so systemd would never retry.
 */
export async function startDemo(): Promise<void> {
  try {
    await resetDemoData();
    console.info("[demo] sample data restored");
  } catch (error) {
    console.error("[demo] reset failed:", error);
    process.exit(1);
  }
}
