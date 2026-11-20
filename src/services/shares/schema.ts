import { z } from "zod";

/** Furthest a link may be set to expire. */
export const SHARE_MAX_DAYS = 90;

export const createShareSchema = z.object({
  kind: z.enum(["doc", "folder"]),
  targetId: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
  maxViews: z.number().int().min(1).max(1000).nullable().default(null),
  label: z.string().trim().max(100).nullable().default(null),
});

export const updateShareSchema = z.object({ revoked: z.literal(true) });
