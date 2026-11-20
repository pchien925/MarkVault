import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { CodedError, errorResponse } from "@/lib/apiError";
import { parseJsonBody } from "@/lib/validation";
import { createAccessChecker } from "@/services/access";
import { getDoc } from "@/services/docs/docs.store";
import { listFolders } from "@/services/folders/folders.store";
import { isSubtreePublic } from "@/services/folders/tree";
import { createShareSchema } from "@/services/shares/schema";
import { createShare, listShares } from "@/services/shares/shares.store";
import type { ShareKind } from "@/services/shares/types";

/** Admin only. Every share link, or one target's with `?kind=doc|folder&targetId=`. */
export async function GET(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const query = new URL(req.url).searchParams;
  const kind = query.get("kind");
  const targetId = query.get("targetId");
  const target = (kind === "doc" || kind === "folder") && targetId ? { kind: kind as ShareKind, targetId } : undefined;
  return NextResponse.json({ data: await listShares(target) });
}

/**
 * Admin only. `{ kind, targetId, expiresAt, maxViews?, label? }` — a new link for one doc or folder.
 * Refused for a public doc, or a folder with nothing private anywhere below it.
 */
export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const input = await parseJsonBody(req, createShareSchema);
    const folders = await listFolders();
    // As a stranger sees it: content a plain link already opens needs no share link.
    const { policyOf } = createAccessChecker(folders, { isAdmin: false, grants: [] });
    if (input.kind === "doc") {
      const doc = await getDoc(input.targetId);
      if (!doc) throw new CodedError("docs.notFound", 404);
      if (!policyOf(doc.folderId).isPrivate) throw new CodedError("shares.publicTarget", 400);
    } else {
      if (!folders.some((f) => f.id === input.targetId)) throw new CodedError("folders.notFound", 404);
      if (isSubtreePublic(folders, input.targetId, (id) => policyOf(id).isPrivate)) throw new CodedError("shares.publicTarget", 400);
    }
    return NextResponse.json({ data: await createShare(input) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
