import { NextResponse, type NextRequest } from "next/server";

/**
 * Next 16's middleware. One job: guard `/admin` — no session cookie means the
 * login page. This only checks that the cookie exists, so any value gets
 * through: every admin page (`requireAdminPage`) and API route
 * (`requireAdmin`) must validate the token itself (`lib/auth.ts`).
 */

/** Kept in sync with `ADMIN_COOKIE` in `lib/auth.ts` (server-only, so not importable here). */
const ADMIN_COOKIE = "mr_admin";

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/admin/login" || req.cookies.get(ADMIN_COOKIE)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = "";
  url.searchParams.set("next", pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
