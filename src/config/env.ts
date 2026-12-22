import { z } from "zod";

const schema = z.object({
  /**
   * Trailing slashes are stripped: every consumer builds URLs as
   * `${SITE_URL}/path`, and a value like `https://x.vn/` would turn each of
   * them into `https://x.vn//path`.
   */
  SITE_URL: z
    .string()
    .url()
    .default("http://localhost:3000")
    .transform((u) => u.replace(/\/+$/, "")),
  /**
   * The admin password: upload, edit, delete, and folder management.
   * No default on purpose — an unset password would leave the admin open.
   */
  ADMIN_PASSWORD: z.string().min(8, "ADMIN_PASSWORD must be at least 8 characters"),
  /** Where docs, folders, media and sessions live. Defaults to `<cwd>/.data`. */
  DATA_DIR: z.string().optional(),
  /** Upload size cap for a single markdown file or image, in megabytes. */
  MAX_UPLOAD_MB: z.coerce.number().positive().default(10),
  /**
   * Public demo: anyone may enter the admin, and DATA_DIR is WIPED and
   * re-seeded on every start (`services/demo/seed.ts`). Never on a real site.
   */
  DEMO_MODE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(raw: Record<string, string | undefined>): Env {
  return schema.parse(raw);
}

/** The only place in the app allowed to touch `process.env`. */
export const env = parseEnv(process.env);
