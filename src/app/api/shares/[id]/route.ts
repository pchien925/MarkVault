import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { updateShareSchema } from "@/services/shares/schema";
import { deleteShare, revokeShare } from "@/services/shares/shares.store";

type Ctx = { params: Promise<{ id: string }> };

/** Admin only. `{ revoked: true }` — the link stops working but stays listed. */
export async function PATCH(req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    await parseJsonBody(req, updateShareSchema);
    return NextResponse.json({ data: await revokeShare((await params).id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    await deleteShare((await params).id);
    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return errorResponse(error);
  }
}
