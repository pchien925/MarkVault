import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Hashing both sides to a fixed 32-byte digest before comparing sidesteps
 * `timingSafeEqual`'s requirement that both buffers be the same length —
 * a length check on the raw strings would itself leak timing information.
 */
export function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}
