import { loadLibrary } from "@/services/library";
import { getMedia } from "@/services/media/media.store";
import { isSafeMediaName, mediaNotFound, serveMedia } from "@/services/media/serve";

/**
 * Serves an uploaded image, if this visitor may read the folder it belongs to.
 *
 * Uploads are kept in `.data/media/` rather than `public/`: writes into
 * `public/` are not served by a standalone production build, and that would
 * also skip the access check. A locked image answers 404, like a missing one.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!isSafeMediaName(name)) return mediaNotFound();
  const media = await getMedia(name);
  if (!media) return mediaNotFound();

  const { access } = await loadLibrary();
  if (!access.canRead(media.folderId)) return mediaNotFound();
  return serveMedia(name, access.policyOf(media.folderId).isPrivate);
}
