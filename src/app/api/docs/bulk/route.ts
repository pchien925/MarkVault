import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { CodedError, errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { bulkUpdateDocs } from "@/services/docs/docs.store";
import { bulkUpdateDocsSchema } from "@/services/docs/schema";
import { getFolder } from "@/services/folders/folders.store";

/** Admin only. `{ ids, folderId?, tags?: { mode, values } }` — move and/or retag many docs at once. */
export async function PATCH(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { ids, ...patch } = await parseJsonBody(req, bulkUpdateDocsSchema);
    if (patch.folderId && !(await getFolder(patch.folderId))) throw new CodedError("folders.notFound", 404);
    return NextResponse.json({ data: await bulkUpdateDocs(ids, patch) });
  } catch (error) {
    return errorResponse(error);
  }
}
