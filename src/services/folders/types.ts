export type FolderAccess = "inherit" | "public" | "private";

export interface PasswordHash {
  hash: string;
  salt: string;
}

/** As stored in `.data/folders.json`. Never sent to the browser: it carries the hash. */
export interface FolderRecord {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  access: FolderAccess;
  password: PasswordHash | null;
  /** Bumped on every password change, so grants issued against the old one stop working. */
  passwordVersion: number;
  createdAt: string;
  updatedAt: string;
}

/** What the UI gets: no hash, plus the resolved path and lock state for this visitor. */
export interface FolderView {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  access: FolderAccess;
  hasPassword: boolean;
  /** Slugs from the root, e.g. `work/notes`. */
  path: string;
  /** Effective visibility after resolving `inherit`. */
  isPrivate: boolean;
  /** Private and not readable by this visitor. */
  locked: boolean;
}
