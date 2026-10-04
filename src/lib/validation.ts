import { z } from "zod";
import { CodedError } from "./apiError";

/** Parses a JSON body against `schema`, or throws a coded 400. */
export async function parseJsonBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const raw = await req.json().catch(() => undefined);
  const result = schema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
    throw new CodedError("request.invalidBody", 400, { detail });
  }
  return result.data;
}

/** `""`, `"root"` and missing all mean the top level. */
export function folderIdParam(value: FormDataEntryValue | string | null | undefined): string | null {
  return typeof value === "string" && value && value !== "root" ? value : null;
}
