import "server-only";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { NextResponse } from "next/server";
import { MEDIA_CONTENT_TYPES, mediaFile } from "./media.store";

export const mediaNotFound = () => NextResponse.json({ message: "Not found" }, { status: 404 });

/** `name` arrives from the URL, so it must never be able to escape the media folder. */
export const isSafeMediaName = (name: string) => path.basename(name) === name;

/**
 * Streams an uploaded image the caller has already cleared for this visitor.
 * `isPrivate` keeps it out of shared caches and makes the browser re-check access.
 */
export async function serveMedia(name: string, isPrivate: boolean): Promise<Response> {
  const ext = name.split(".").pop()!.toLowerCase();
  const file = mediaFile(name);
  try {
    const info = await stat(file);
    const stream = Readable.toWeb(createReadStream(file)) as WebReadableStream<Uint8Array>;
    return new NextResponse(stream as unknown as BodyInit, {
      headers: {
        "Content-Type": MEDIA_CONTENT_TYPES[ext] ?? "application/octet-stream",
        "Content-Length": String(info.size),
        // The URL embeds a uuid, so its bytes never change.
        "Cache-Control": isPrivate ? "private, no-store" : "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        // An SVG opened as a document (not via <img>) runs as this origin.
        // Sanitising at upload is the first line; this makes a bypass inert.
        ...(ext === "svg" && { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" }),
      },
    });
  } catch {
    return mediaNotFound();
  }
}
