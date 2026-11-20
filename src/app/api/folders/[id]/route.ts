import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { hasDocsInFolder } from "@/services/docs/docs.store";
import { deleteFolder, updateFolder } from "@/services/folders/folders.store";
import { updateFolderSchema } from "@/services/folders/schema";
import { deleteSharesFor } from "@/services/shares/shares.store";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const folder = await updateFolder((await params).id, await parseJsonBody(req, updateFolderSchema));
    return NextResponse.json({ data: { id: folder.id } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await params;
    await deleteFolder(id, hasDocsInFolder);
    await deleteSharesFor({ kind: "folder", targetId: id });
    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return errorResponse(error);
  }
}
