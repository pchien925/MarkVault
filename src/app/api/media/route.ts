import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { CodedError, errorResponse } from "@/lib/apiError";
import { folderIdParam } from "@/lib/validation";
import { getFolder } from "@/services/folders/folders.store";
import { uploadMedia } from "@/services/media/upload";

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
    const folderId = folderIdParam(form.get("folderId"));
    if (folderId && !(await getFolder(folderId))) throw new CodedError("folders.notFound", 404);
    const media = await uploadMedia(file, folderId);
    return NextResponse.json(
      { data: { name: media.name, url: `/api/media/${media.name}`, alt: file.name.replace(/\.[^.]+$/, "") } },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
