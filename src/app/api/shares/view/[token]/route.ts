import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isCrossSiteRequest } from "@/lib/auth";
import { apiError } from "@/lib/apiError";
import { findShareByToken, recordView } from "@/services/shares/shares.store";
import { shareSeenCookie, shareStatus } from "@/services/shares/types";

/**
 * Counts a view of a share link, once per browser. The share page calls this
 * from the client after it renders, rather than counting at render time:
 * link-preview bots (chat apps fetching the URL to draw a card) do not run
 * script, so they do not eat the view limit. The trade-off is that a client
 * with script off reads without being counted — the limit is soft; expiry
 * and revocation are still enforced on the server for every request.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (await isCrossSiteRequest()) return apiError("auth.forbidden", 403);
  const share = await findShareByToken((await params).token);
  if (!share) return apiError("shares.unavailable", 404);

  const jar = await cookies();
  const name = shareSeenCookie(share.id);
  if (jar.get(name)?.value === "1") {
    const status = shareStatus(share);
    return status === "active" || status === "exhausted"
      ? NextResponse.json({ data: { counted: false } })
      : apiError("shares.unavailable", 404);
  }

  if (!(await recordView(share.id))) return apiError("shares.unavailable", 404);
  const maxAge = Math.max(1, Math.ceil((new Date(share.expiresAt).getTime() - Date.now()) / 1000));
  jar.set(name, "1", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  return NextResponse.json({ data: { counted: true } });
}
