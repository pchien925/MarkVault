import { NextResponse } from "next/server";
import { createAdminSession } from "@/lib/auth";
import { apiError } from "@/lib/apiError";
import { clientKey, createPasswordLimiter } from "@/lib/rate-limit";

const limiter = createPasswordLimiter("auth");

export async function POST(req: Request) {
  const key = clientKey(req);
  const retryAfter = limiter.retryAfter(key);
  if (retryAfter) {
    return apiError("auth.tooManyAttempts", 429, { headers: { "Retry-After": String(retryAfter) } });
  }

  const { password } = ((await req.json().catch(() => null)) ?? {}) as { password?: unknown };
  if (typeof password !== "string" || !password || !(await createAdminSession(password))) {
    await limiter.fail(key);
    return apiError("auth.incorrectPassword", 401);
  }

  limiter.succeed(key);
  return NextResponse.json({ data: { ok: true } });
}
