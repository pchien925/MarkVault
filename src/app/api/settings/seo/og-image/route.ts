import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { demoLocked } from "@/lib/demo";
import { CodedError, errorResponse } from "@/lib/apiError";
import { removeOgImage, setOgImage } from "@/services/settings/seo.store";

/** Admin only: uploads (`file`) the share image, replacing the old one. */
export async function POST(req: Request) {
  const denied = (await requireAdmin()) ?? demoLocked();
  if (denied) return denied;
  try {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) throw new CodedError("media.noFile", 400);
    return NextResponse.json({ data: await setOgImage(file) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Admin only: removes the share image, file included. */
export async function DELETE() {
  const denied = (await requireAdmin()) ?? demoLocked();
  if (denied) return denied;
  try {
    return NextResponse.json({ data: await removeOgImage() });
  } catch (error) {
    return errorResponse(error);
  }
}
