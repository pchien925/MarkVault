import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { CodedError, errorResponse } from "@/lib/apiError";
import { folderIdParam } from "@/lib/validation";
import { saveMedia } from "@/services/media/media.store";

/**
 * Admin only: stores one image (`file`) under the folder of the doc being
 * edited (`folderId`) and answers with the URL to put in the markdown.
 */
export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new CodedError("media.noFile", 400);
    const media = await saveMedia(file, folderIdParam(form.get("folderId")));
    return NextResponse.json(
      { data: { name: media.name, url: `/api/media/${media.name}`, alt: file.name.replace(/\.[^.]+$/, "") } },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
