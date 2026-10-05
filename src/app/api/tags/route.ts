import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { createTagSchema } from "@/services/tags/schema";
import { listTagViews } from "@/services/tags/tags.service";
import { createTag } from "@/services/tags/tags.store";

/** Admin only: every tag with its doc count, including unused ones. */
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json({ data: await listTagViews() });
}

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const tag = await createTag((await parseJsonBody(req, createTagSchema)).name);
    return NextResponse.json({ data: { name: tag.name } }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
