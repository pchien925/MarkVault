import { NextResponse } from "next/server";
import { grantFolderAccess, isCrossSiteRequest } from "@/lib/auth";
import { apiError, errorResponse } from "@/lib/apiError";
import { clientKey, createPasswordLimiter } from "@/lib/rate-limit";
import { parseJsonBody } from "@/lib/validation";
import { getFolder } from "@/services/folders/folders.store";
import { verifyPassword } from "@/services/folders/password";
import { unlockSchema } from "@/services/folders/schema";

const limiter = createPasswordLimiter("unlock");

/**
 * Trades a folder password for a grant on this visitor's `mr_access` session.
 * Limited per client *and* folder, so guessing one folder does not lock the
 * visitor out of the others.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (await isCrossSiteRequest()) return apiError("auth.forbidden", 403);
  const { id } = await params;
  const key = `${clientKey(req)}:${id}`;
  const retryAfter = limiter.retryAfter(key);
  if (retryAfter) {
    return apiError("auth.tooManyAttempts", 429, { headers: { "Retry-After": String(retryAfter) } });
  }

  try {
    const { password } = await parseJsonBody(req, unlockSchema);
    const folder = await getFolder(id);
    // Same answer for "no such folder" and "wrong password", so ids cannot be probed.
    if (!folder || folder.access !== "private" || !folder.password || !(await verifyPassword(password, folder.password))) {
      await limiter.fail(key);
      return apiError("auth.incorrectPassword", 401);
    }
    limiter.succeed(key);
    await grantFolderAccess({ folderId: folder.id, passwordVersion: folder.passwordVersion });
    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return errorResponse(error);
  }
}
