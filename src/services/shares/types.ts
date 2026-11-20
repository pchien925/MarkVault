/** A link opens one doc, or a folder with every doc and folder below it. */
export type ShareKind = "doc" | "folder";

/** As stored in `.data/shares.json`. Admin-only: it carries the token. */
export interface ShareRecord {
  id: string;
  /** The secret in the link `/s/<token>`. Kept in the clear so the admin can copy the link again. */
  token: string;
  kind: ShareKind;
  /** The doc's or the folder's id, per `kind`. */
  targetId: string;
  /** A note for the admin, e.g. who the link was sent to. */
  label: string | null;
  createdAt: string;
  expiresAt: string;
  /** `null` means unlimited. */
  maxViews: number | null;
  viewCount: number;
  lastViewedAt: string | null;
  revokedAt: string | null;
}

export type ShareStatus = "active" | "expired" | "revoked" | "exhausted";

/** What the admin UI gets: the record plus its status right now. */
export interface ShareView extends ShareRecord {
  status: ShareStatus;
}

/** Revoked and expired take precedence over exhausted: those are hard stops. */
export function shareStatus(share: ShareRecord, now: Date = new Date()): ShareStatus {
  if (share.revokedAt) return "revoked";
  if (new Date(share.expiresAt).getTime() <= now.getTime()) return "expired";
  if (share.maxViews !== null && share.viewCount >= share.maxViews) return "exhausted";
  return "active";
}

/**
 * Whether this share may be read by a visitor. `seenBefore` — the visitor's
 * browser already counted a view — lets someone who opened the link keep
 * reading after the view limit is reached, until it expires or is revoked.
 */
export function shareReadable(share: ShareRecord, seenBefore: boolean, now: Date = new Date()): boolean {
  const status = shareStatus(share, now);
  return status === "active" || (status === "exhausted" && seenBefore);
}

/** The cookie that marks "this browser already counted a view of share `id`". */
export const shareSeenCookie = (id: string) => `mr_share_${id}`;
