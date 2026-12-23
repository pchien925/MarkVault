import { env } from "@/config/env";
import { apiError, CodedError } from "./apiError";

const MB = 1024 * 1024;

/** Ceilings for the public demo, so strangers cannot fill the server's disk before the nightly reset. */
export const DEMO_LIMITS = {
  docs: 100,
  docBytes: 2 * MB,
  folders: 40,
  media: 60,
  mediaBytes: 50 * MB,
  shares: 100,
  tags: 200,
  sessions: 300,
} as const;

/**
 * Rendering takes thousands of times a doc's size in memory, and the demo runs
 * on a 128 MB heap: running out restarts it, which wipes every visitor's work.
 */
export const DEMO_MAX_DOC_BYTES = 20 * 1024;

/** Inline marks (`*`, `[`, …) one paragraph may hold: parsing time grows with their square, so 20 KB of `*a ` takes half a minute. */
const MAX_PARAGRAPH_MARKS = 1000;
/** A blank line, or a bullet indented too little to be a paragraph's continuation. */
const PARAGRAPH_BREAK = /\n(?=[ \t]*\r?\n| {0,3}[-+*][ \t]+\S)/;

/** False when the demo would hold more than its share of `kind`. Always true on a normal site. */
export function hasDemoRoom(kind: keyof typeof DEMO_LIMITS, next: number): boolean {
  return !env.DEMO_MODE || next <= DEMO_LIMITS[kind];
}

/** Throws when the demo would hold `next` of `kind`. Does nothing on a normal site. */
export function assertDemoRoom(kind: keyof typeof DEMO_LIMITS, next: number): void {
  if (!hasDemoRoom(kind, next)) throw new CodedError("demo.limit", 409);
}

/** Throws when a doc is too big or too dense for the demo to render. Does nothing on a normal site. */
export function assertDemoRenderable(content: string): void {
  if (!env.DEMO_MODE) return;
  if (Buffer.byteLength(content) > DEMO_MAX_DOC_BYTES) {
    throw new CodedError("demo.docTooLarge", 413, { maxKb: DEMO_MAX_DOC_BYTES / 1024 });
  }
  if (content.split(PARAGRAPH_BREAK).some((p) => (p.match(/[*_~[`<]/g)?.length ?? 0) > MAX_PARAGRAPH_MARKS)) {
    throw new CodedError("demo.docTooComplex", 400);
  }
}

/** Guard for routes the demo keeps read-only: `null` means go ahead. */
export function demoLocked(): Response | null {
  return env.DEMO_MODE ? apiError("demo.disabled", 403) : null;
}
