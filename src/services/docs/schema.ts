import { z } from "zod";

const MAX_CONTENT = 5 * 1024 * 1024;

export const tagsSchema = z.array(z.string().trim().min(1).max(40)).max(20);

export const createDocSchema = z.object({
  content: z.string().max(MAX_CONTENT),
  title: z.string().trim().max(200).optional(),
  folderId: z.string().nullable().default(null),
  tags: tagsSchema.optional(),
});

export const updateDocSchema = z.object({
  content: z.string().max(MAX_CONTENT).optional(),
  title: z.string().trim().max(200).optional(),
  folderId: z.string().nullable().optional(),
  tags: tagsSchema.optional(),
});

export const bulkUpdateDocsSchema = z
  .object({
    ids: z.array(z.string()).min(1).max(500),
    folderId: z.string().nullable().optional(),
    tags: z.object({ mode: z.enum(["add", "remove", "replace"]), values: tagsSchema }).optional(),
  })
  .refine((v) => v.folderId !== undefined || v.tags !== undefined, { message: "nothing to update" });

export const MARKDOWN_EXTENSIONS = ["md", "markdown", "txt"];

export function isMarkdownFile(name: string): boolean {
  return MARKDOWN_EXTENSIONS.includes(name.split(".").pop()?.toLowerCase() ?? "");
}

/** `"a, b"` → `["a", "b"]`. */
export function splitTags(value: FormDataEntryValue | null): string[] {
  return typeof value === "string" ? value.split(",").map((t) => t.trim()).filter(Boolean) : [];
}
