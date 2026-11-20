/** Folder-tree walks over plain `{ id, parentId }`: usable on records and views, server and client. */

type Node = { id: string; parentId: string | null };

/** `rootId` and every folder below it, at any depth. */
export function subtreeIds(folders: Node[], rootId: string): Set<string> {
  const ids = new Set([rootId]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const f of folders) {
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id);
        grew = true;
      }
    }
  }
  return ids;
}

/** No folder from `rootId` down is private: plain `/f/…` links already open all of it. */
export function isSubtreePublic(folders: Node[], rootId: string, isPrivate: (id: string) => boolean): boolean {
  for (const id of subtreeIds(folders, rootId)) if (isPrivate(id)) return false;
  return true;
}
