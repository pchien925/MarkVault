import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { apiError, CodedError, errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { deleteDoc, getDoc, readDocContent, updateDoc } from "@/services/docs/docs.store";
import { updateDocSchema } from "@/services/docs/schema";
import { getFolder } from "@/services/folders/folders.store";
import { loadLibrary } from "@/services/library";
import { deleteSharesFor } from "@/services/shares/shares.store";

type Ctx = { params: Promise<{ id: string }> };

/** A doc and its raw markdown. A locked doc answers 404, like a missing one. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const { docs, access } = await loadLibrary();
  const doc = docs.find((d) => d.id === id);
  if (!doc || !access.canRead(doc.folderId)) return apiError("docs.notFound", 404);
  return NextResponse.json({ data: { doc, content: await readDocContent(id) } });
}

export async function PUT(req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const patch = await parseJsonBody(req, updateDocSchema);
    if (patch.folderId && !(await getFolder(patch.folderId))) throw new CodedError("folders.notFound", 404);
    return NextResponse.json({ data: await updateDoc((await params).id, patch) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const { id } = await params;
    if (!(await getDoc(id))) throw new CodedError("docs.notFound", 404);
    await deleteDoc(id);
    await deleteSharesFor({ kind: "doc", targetId: id });
    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return errorResponse(error);
  }
}
