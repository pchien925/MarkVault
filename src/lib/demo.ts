import { env } from "@/config/env";
import { apiError, CodedError } from "./apiError";

const MB = 1024 * 1024;

/** Ceilings for the public demo, so strangers cannot fill the server's disk before the nightly reset. */
export const DEMO_LIMITS = {
  docs: 100,
  docBytes: 20 * MB,
  folders: 40,
  media: 60,
  mediaBytes: 50 * MB,
  shares: 100,
  tags: 200,
} as const;

/** False when the demo would hold more than its share of `kind`. Always true on a normal site. */
export function hasDemoRoom(kind: keyof typeof DEMO_LIMITS, next: number): boolean {
  return !env.DEMO_MODE || next <= DEMO_LIMITS[kind];
}

/** Throws when the demo would hold `next` of `kind`. Does nothing on a normal site. */
export function assertDemoRoom(kind: keyof typeof DEMO_LIMITS, next: number): void {
  if (!hasDemoRoom(kind, next)) throw new CodedError("demo.limit", 409);
}

/** Guard for routes the demo keeps read-only: `null` means go ahead. */
export function demoLocked(): Response | null {
  return env.DEMO_MODE ? apiError("demo.disabled", 403) : null;
}
