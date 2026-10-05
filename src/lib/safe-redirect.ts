const BASE = "http://internal.invalid";

/**
 * `next` as a same-site path, or `fallback`. A prefix check is not enough:
 * browsers read `/\evil.com` and `/<tab>/evil.com` as `//evil.com`, so the
 * value goes through the URL parser — which applies the same rules — and must
 * still land on our own origin.
 */
export function safeNextPath(next: string | undefined, fallback = "/admin"): string {
  if (!next?.startsWith("/")) return fallback;
  try {
    const url = new URL(next, BASE);
    return url.origin === BASE ? url.pathname + url.search + url.hash : fallback;
  } catch {
    return fallback;
  }
}
