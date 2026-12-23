import { NextResponse } from "next/server";
import { env } from "@/config/env";
import { apiError } from "@/lib/apiError";
import { createAdminSession, isAdmin, isCrossSiteRequest } from "@/lib/auth";

/** Demo only: opens an admin session without a password. Answers 404 on a normal site. */
export async function POST() {
  if (!env.DEMO_MODE) return apiError("request.notFound", 404);
  if (await isCrossSiteRequest()) return apiError("auth.forbidden", 403);
  if (!(await isAdmin())) await createAdminSession(env.ADMIN_PASSWORD);
  return NextResponse.json({ data: { ok: true } });
}
