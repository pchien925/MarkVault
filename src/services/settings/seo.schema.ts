import { z } from "zod";

/** The form's fields. The share image has its own upload/delete route. */
export const seoSettingsSchema = z.object({
  siteName: z.string().trim().min(1).max(80),
  titleTemplate: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v.includes("%s"), { message: 'Phải chứa "%s" — chỗ đặt tiêu đề trang' }),
  description: z.string().trim().max(300),
  keywords: z
    .array(z.string().trim().min(1).max(50))
    .max(20)
    .transform((list) => [...new Set(list)]),
  /** `@handle`, or empty for none. */
  twitterHandle: z
    .string()
    .trim()
    .regex(/^(@\w{1,15})?$/, { message: "Dạng @ten, tối đa 15 ký tự" }),
  allowIndexing: z.boolean(),
  sitemapEnabled: z.boolean(),
});

export type SeoSettingsInput = z.infer<typeof seoSettingsSchema>;
