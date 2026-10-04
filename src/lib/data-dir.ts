import path from "node:path";
import { env } from "@/config/env";

/** Root of everything the app stores: `.data/` unless `DATA_DIR` says otherwise. */
export function dataDir(): string {
  return env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(process.cwd(), ".data");
}

export function dataPath(...parts: string[]): string {
  return path.join(dataDir(), ...parts);
}
