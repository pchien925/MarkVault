import "server-only";
import { cache } from "react";
import { getAccessContext } from "@/lib/auth";
import { createAccessChecker } from "./access";
import { listDocs } from "./docs/docs.store";
import { listFolders, toFolderViews } from "./folders/folders.store";

/**
 * Everything a page or route needs to answer "what may this visitor see":
 * the raw lists, the visitor's access, and the filtered views. Every public
 * read goes through here so no listing forgets the access check.
 *
 * `cache` makes it once per request: layout, metadata and page share it.
 */
export const loadLibrary = cache(async () => {
  const [folders, docs, ctx] = await Promise.all([listFolders(), listDocs(), getAccessContext()]);
  const access = createAccessChecker(folders, ctx);
  const readableDocs = docs.filter((d) => access.canRead(d.folderId));
  const tags = [...new Set(readableDocs.flatMap((d) => d.tags))].sort();
  return {
    folders,
    docs,
    ctx,
    access,
    folderViews: toFolderViews(folders, ctx),
    readableDocs,
    tags,
  };
});

export type Library = Awaited<ReturnType<typeof loadLibrary>>;
