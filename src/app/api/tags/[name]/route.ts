import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { renameTagSchema } from "@/services/tags/schema";
import { deleteTagEverywhere, renameTagEverywhere } from "@/services/tags/tags.service";

type Ctx = { params: Promise<{ name: string }> };

async function tagName({ params }: Ctx) {
  const { name } = await params;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** Renames the tag on every doc that carries it. */
export async function PATCH(req: Request, ctx: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const name = await renameTagEverywhere(await tagName(ctx), (await parseJsonBody(req, renameTagSchema)).name);
    return NextResponse.json({ data: { name } });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Deletes the tag and strips it from every doc. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    await deleteTagEverywhere(await tagName(ctx));
    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return errorResponse(error);
  }
}
