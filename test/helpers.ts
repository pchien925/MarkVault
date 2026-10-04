import { promises as fs } from "node:fs";

export async function resetDataDir(): Promise<void> {
  await fs.rm(process.env.DATA_DIR!, { recursive: true, force: true });
}
