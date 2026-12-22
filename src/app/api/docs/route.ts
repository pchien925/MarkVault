import { NextResponse } from "next/server";
import { env } from "@/config/env";
import { requireAdmin } from "@/lib/auth";
import { apiErrorMessage, CodedError, errorResponse } from "@/lib/apiError";
import { folderIdParam, parseJsonBody } from "@/lib/validation";
import { createDoc, readDocContent } from "@/services/docs/docs.store";
import { createDocSchema, isMarkdownFile, splitTags } from "@/services/docs/schema";
import { searchDocs } from "@/services/docs/search";
import type { DocRecord } from "@/services/docs/types";
import { getFolder } from "@/services/folders/folders.store";
import { loadLibrary } from "@/services/library";

/**
 * Docs this visitor may read.
 *   ?q=      — search title, tags and body (returns `SearchHit[]`)
 *   ?folder= — one folder's docs (`root` for the top level)
 *   ?tag=    — docs with that tag
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const { readableDocs } = await loadLibrary();

  const q = params.get("q")?.trim();
  if (q) {
    const entries = await Promise.all(readableDocs.map(async (doc) => ({ doc, content: await readDocContent(doc.id) })));
    return NextResponse.json({ data: searchDocs(entries, q) });
  }

  let docs = readableDocs;
  if (params.has("folder")) {
    const folderId = folderIdParam(params.get("folder"));
    docs = docs.filter((d) => d.folderId === folderId);
  }
  const tag = params.get("tag");
  if (tag) docs = docs.filter((d) => d.tags.includes(tag));
  return NextResponse.json({ data: docs });
}

async function assertFolder(folderId: string | null) {
  if (folderId && !(await getFolder(folderId))) throw new CodedError("folders.notFound", 404);
}

/**
 * Admin only. Either a multipart upload (`files`, `folderId`, `tags`) — one
 * request may carry many files, each succeeding or failing on its own — or a
 * JSON body `{ content, title?, folderId, tags? }` from the editor.
 */
export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    if (!req.headers.get("content-type")?.includes("multipart/form-data")) {
      const input = await parseJsonBody(req, createDocSchema);
      await assertFolder(input.folderId);
      return NextResponse.json({ data: await createDoc(input) }, { status: 201 });
    }

    const form = await req.formData();
    const folderId = folderIdParam(form.get("folderId"));
    await assertFolder(folderId);
    const tags = splitTags(form.get("tags"));
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    if (files.length === 0) throw new CodedError("docs.noFile", 400);

    const created: DocRecord[] = [];
    const errors: { name: string; message: string }[] = [];
    for (const file of files) {
      if (!isMarkdownFile(file.name)) {
        errors.push({ name: file.name, message: apiErrorMessage("docs.unsupportedType", { name: file.name }) });
      } else if (file.size > env.MAX_UPLOAD_MB * 1024 * 1024) {
        errors.push({ name: file.name, message: apiErrorMessage("docs.tooLarge", { name: file.name, maxMb: env.MAX_UPLOAD_MB }) });
      } else {
        try {
          created.push(await createDoc({ content: await file.text(), filename: file.name, folderId, tags }));
        } catch (error) {
          if (!(error instanceof CodedError)) throw error;
          errors.push({ name: file.name, message: error.message });
        }
      }
    }
    return NextResponse.json({ data: { created, errors } }, { status: created.length ? 201 : 400 });
  } catch (error) {
    return errorResponse(error);
  }
}
