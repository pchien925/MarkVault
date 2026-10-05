import { promises as fs } from "node:fs";
import path from "node:path";

/** Reads a JSON file, falling back when it is missing or unreadable. */
export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

/**
 * Write-then-rename, so a crash mid-write cannot leave a half-written file
 * that `readJson` would then treat as empty. Owner-only modes: the data dir
 * holds session tokens and password hashes, and other users or apps on the
 * same server must not read them (ignored on Windows).
 */
export async function writeFileAtomic(file: string, data: string | Uint8Array): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, data, { mode: 0o600 });
  await fs.rename(tmp, file);
}

export function writeJson(file: string, value: unknown): Promise<void> {
  return writeFileAtomic(file, JSON.stringify(value, null, 2));
}

/**
 * Mutations are read-modify-write on one file, so two at once would each
 * read the same list and the second write would drop the first's change.
 * Queueing them in-process is enough: the app runs as a single process.
 * One queue per key (usually the file path).
 */
const queues = new Map<string, Promise<unknown>>();
export function serialised<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).then(task, task);
  queues.set(
    key,
    run.catch(() => undefined),
  );
  return run;
}
