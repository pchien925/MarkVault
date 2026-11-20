import "server-only";
import { scryptSync } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/config/env";
import {
  addGrant,
  deleteSession,
  getSession,
  removeGrant,
  saveSession,
  SESSION_MAX_AGE_SECONDS,
  type FolderGrant,
} from "./session-store";
import { timingSafeEqualString } from "./timing-safe-equal";
import { apiError } from "./apiError";

/** Kept in sync with `src/proxy.ts`, which cannot import server-only code. */
export const ADMIN_COOKIE = "mr_admin";
export const ACCESS_COOKIE = "mr_access";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE_SECONDS,
};

/**
 * Every admin session stores a tag derived from the `ADMIN_PASSWORD` it was
 * opened with, so changing the password (and restarting) logs out every
 * existing session. scrypt rather than a plain hash: should `sessions.json`
 * leak, guessing the password from the tag stays as slow as from the folder
 * password hashes kept next to it. Cached per password value — computing it
 * costs tens of milliseconds and `isAdmin()` runs on every admin request.
 */
let tagCache: { password: string; tag: string } | null = null;
function adminSecretTag(): string {
  if (tagCache?.password !== env.ADMIN_PASSWORD) {
    const tag = scryptSync(env.ADMIN_PASSWORD, "markvault-admin-session-v1", 32).toString("hex");
    tagCache = { password: env.ADMIN_PASSWORD, tag };
  }
  return tagCache.tag;
}

/**
 * The token never reaches client JavaScript: it lives in an httpOnly cookie
 * holding a random token checked against `.data/sessions.json`, so a session
 * can actually be revoked (logout, or expiry) rather than just being a marker
 * whose mere presence was trusted.
 */
export async function createAdminSession(password: string): Promise<boolean> {
  if (!timingSafeEqualString(password, env.ADMIN_PASSWORD)) return false;
  const token = await saveSession("admin", [], adminSecretTag());
  (await cookies()).set(ADMIN_COOKIE, token, COOKIE_OPTIONS);
  return true;
}

export async function destroyAdminSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (token) await deleteSession(token);
  jar.delete(ADMIN_COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  const session = token ? await getSession(token, "admin") : null;
  return !!session?.secretTag && timingSafeEqualString(session.secretTag, adminSecretTag());
}

/**
 * First line of every admin page. The `(panel)` layout's check is not enough:
 * a layout does not stop its pages from rendering into the RSC payload, so a
 * request with any `mr_admin` cookie (which is all `proxy.ts` looks for)
 * would get the page's data alongside the redirect.
 */
export async function requireAdminPage(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

/** What the current visitor may read: everything (admin) or what they unlocked. */
export interface AccessContext {
  isAdmin: boolean;
  grants: FolderGrant[];
}

export async function getAccessContext(): Promise<AccessContext> {
  if (await isAdmin()) return { isAdmin: true, grants: [] };
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const session = token ? await getSession(token, "viewer") : null;
  return { isAdmin: false, grants: session?.grants ?? [] };
}

/** Records that this visitor unlocked `grant.folderId`, creating their viewer session on first use. */
export async function grantFolderAccess(grant: FolderGrant): Promise<void> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  if (token && (await addGrant(token, grant))) return;
  const fresh = await saveSession("viewer", [grant]);
  jar.set(ACCESS_COOKIE, fresh, COOKIE_OPTIONS);
}

export async function revokeFolderAccess(folderId: string): Promise<void> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (token) await removeGrant(token, folderId);
}

/**
 * True when the browser says this request was started by another site.
 *
 * `SameSite=Lax` on the cookie already keeps it off cross-site POSTs, but this
 * is a second line of defence. `Sec-Fetch-Site` is authoritative where sent;
 * the `Origin` header is the fallback, checked against the host the request
 * actually arrived on rather than `SITE_URL`, so reaching the box by IP
 * instead of its domain still works.
 */
export async function isCrossSiteRequest(): Promise<boolean> {
  const h = await headers();
  const fetchSite = h.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "cross-site";

  const origin = h.get("origin");
  if (!origin) return false;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

/** Guard for admin-only API route handlers: `null` means go ahead. */
export async function requireAdmin(): Promise<Response | null> {
  if (await isCrossSiteRequest()) return apiError("auth.forbidden", 403);
  if (await isAdmin()) return null;
  return apiError("auth.unauthorised", 401);
}
