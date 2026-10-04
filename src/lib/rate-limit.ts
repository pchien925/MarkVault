const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

/**
 * Global backstop, independent of client identity. The per-client counter can
 * be bypassed by rotating `x-forwarded-for` (a client-supplied header), so this
 * counts every failed attempt and slows the whole endpoint down once failures
 * spike. It never hard-locks — that would let an attacker lock out the real
 * user — it only adds a growing delay.
 */
const GLOBAL_THRESHOLD = 20;
const GLOBAL_STEP_MS = 250;
const GLOBAL_MAX_DELAY_MS = 5000;

interface FailureRecord {
  count: number;
  firstAt: number;
  until: number;
}

export function clientKey(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Failed password attempts, in memory. The app runs as a single process, so a
 * Map is enough — a lockout only needs to outlast a guessing loop, not a restart.
 */
export function createPasswordLimiter(label: string) {
  const failures = new Map<string, FailureRecord>();
  let globalFailures: number[] = [];

  /**
   * Drop entries whose window has fully elapsed so the Map cannot grow without
   * bound — a spoofed `x-forwarded-for` would otherwise mint a key per request.
   */
  function cleanup(now: number) {
    for (const [k, v] of failures) {
      if (v.until <= now && now - v.firstAt >= LOCKOUT_MS) failures.delete(k);
    }
  }

  return {
    /** Seconds until `key` may try again, or 0 when it is not locked out. */
    retryAfter(key: string, now = Date.now()): number {
      cleanup(now);
      const record = failures.get(key);
      return record && record.until > now ? Math.ceil((record.until - now) / 1000) : 0;
    },

    async fail(key: string, now = Date.now()): Promise<void> {
      const record = failures.get(key);
      // Failures are counted within a rolling window; an older record starts over.
      const next = record && now - record.firstAt < LOCKOUT_MS ? record : { count: 0, firstAt: now, until: 0 };
      next.count += 1;
      if (next.count >= MAX_FAILURES) next.until = now + LOCKOUT_MS;
      failures.set(key, next);
      globalFailures = [...globalFailures.filter((t) => now - t < LOCKOUT_MS), now];
      console.warn(`[${label}] failed attempt from ${key} (${next.count}/${MAX_FAILURES})${next.until ? " — locked out" : ""}`);
      const delay = Math.min(
        Math.max(0, globalFailures.length - GLOBAL_THRESHOLD) * GLOBAL_STEP_MS,
        GLOBAL_MAX_DELAY_MS,
      );
      if (delay) await sleep(delay);
    },

    succeed(key: string): void {
      failures.delete(key);
    },
  };
}
