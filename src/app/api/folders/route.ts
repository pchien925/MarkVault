import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { createFolder } from "@/services/folders/folders.store";
import { createFolderSchema } from "@/services/folders/schema";
import { loadLibrary } from "@/services/library";

/** The folder tree this visitor may see, with lock state. */
export async function GET() {
  const { folderViews } = await loadLibrary();
  return NextResponse.json({ data: folderViews });
}

export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const folder = await createFolder(await parseJsonBody(req, createFolderSchema));
    return NextResponse.json({ data: { id: folder.id } }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
