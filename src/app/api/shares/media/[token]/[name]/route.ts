import { mediaUsedBy } from "@/services/docs/docs.store";
import { getMedia } from "@/services/media/media.store";
import { isSafeMediaName, mediaNotFound, serveMedia } from "@/services/media/serve";
import { resolveShare, scopeDocs } from "@/services/shares/visit";

/**
 * An image inside a shared doc. Only images the bodies of the link's docs
 * actually point at: the link opens those docs, not every image in a folder.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; name: string }> }) {
  const { token, name } = await params;
  if (!isSafeMediaName(name) || !(await getMedia(name))) return mediaNotFound();
  const found = await resolveShare(token);
  if (!found || !(await mediaUsedBy(scopeDocs(found.scope))).has(name)) return mediaNotFound();
  return serveMedia(name, true);
}
