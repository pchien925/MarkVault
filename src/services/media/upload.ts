import "server-only";
import { CodedError } from "@/lib/apiError";
import { dropUnusedMedia } from "../docs/docs.store";
import { saveMedia, type MediaRecord } from "./media.store";

/** An image this new may belong to a draft that is not saved yet. */
const DRAFT_MINUTES = 15;

/**
 * `saveMedia`, except that a full demo first drops old images no doc uses:
 * nothing in the admin can delete those, so uploads would stay blocked until
 * the nightly reset. (`demo.limit` never happens on a normal site.)
 */
export async function uploadMedia(file: File, folderId: string | null): Promise<MediaRecord> {
  try {
    return await saveMedia(file, folderId);
  } catch (error) {
    if (!(error instanceof CodedError) || error.code !== "demo.limit") throw error;
    if ((await dropUnusedMedia(new Date(Date.now() - DRAFT_MINUTES * 60_000))) === 0) throw error;
    return saveMedia(file, folderId);
  }
}
