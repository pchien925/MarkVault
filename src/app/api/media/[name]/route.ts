import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { NextResponse } from "next/server";
import { loadLibrary } from "@/services/library";
import { getMedia, MEDIA_CONTENT_TYPES, mediaFile } from "@/services/media/media.store";

/**
 * Serves an uploaded image, if this visitor may read the folder it belongs to.
 *
 * Uploads are kept in `.data/media/` rather than `public/`: writes into
 * `public/` are not served by a standalone production build, and that would
 * also skip the access check. A locked image answers 404, like a missing one.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const notFound = () => NextResponse.json({ message: "Not found" }, { status: 404 });
  const { name } = await params;

  // `name` arrives from the URL, so it must never be able to escape the media folder.
  if (path.basename(name) !== name) return notFound();
  const media = await getMedia(name);
  if (!media) return notFound();

  const { access } = await loadLibrary();
  if (!access.canRead(media.folderId)) return notFound();
  const isPrivate = access.policyOf(media.folderId).isPrivate;

  const ext = name.split(".").pop()!.toLowerCase();
  const file = mediaFile(name);
  try {
    const info = await stat(file);
    const stream = Readable.toWeb(createReadStream(file)) as WebReadableStream<Uint8Array>;
    return new NextResponse(stream as unknown as BodyInit, {
      headers: {
        "Content-Type": MEDIA_CONTENT_TYPES[ext] ?? "application/octet-stream",
        "Content-Length": String(info.size),
        // The URL embeds a uuid, so its bytes never change — but a private
        // image must not sit in a shared cache, and must re-check access.
        "Cache-Control": isPrivate ? "private, no-store" : "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        // An SVG opened as a document (not via <img>) runs as this origin.
        // Sanitising at upload is the first line; this makes a bypass inert.
        ...(ext === "svg" && { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" }),
      },
    });
  } catch {
    return notFound();
  }
}
