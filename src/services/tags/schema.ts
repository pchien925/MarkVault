import { z } from "zod";

export const tagNameSchema = z.string().trim().min(1).max(40);

export const createTagSchema = z.object({ name: tagNameSchema });

export const renameTagSchema = z.object({ name: tagNameSchema });
