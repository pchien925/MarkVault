import { z } from "zod";

export const folderAccessSchema = z.enum(["inherit", "public", "private"]);

export const createFolderSchema = z.object({
  name: z.string().trim().min(1).max(100),
  parentId: z.string().nullable().default(null),
  access: folderAccessSchema.default("inherit"),
  password: z.string().min(1).max(200).optional(),
});

export const updateFolderSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  parentId: z.string().nullable().optional(),
  access: folderAccessSchema.optional(),
  /** A new password; `null` removes it. */
  password: z.string().min(1).max(200).nullable().optional(),
});

export const unlockSchema = z.object({ password: z.string().min(1).max(200) });
