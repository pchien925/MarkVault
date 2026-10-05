import { Globe, Lock } from "lucide-react";
import type { FolderView } from "@/services/folders/types";

/** Access shown as a small icon; the full wording lives in `accessTitle`. */
export function AccessIcon({ folder }: { folder: FolderView }) {
  if (folder.access === "private") {
    return <Lock className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-label="Riêng tư" />;
  }
  if (folder.access === "public") {
    return <Globe className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Công khai" />;
  }
  return null;
}

export function accessTitle(folder: FolderView) {
  if (folder.access === "private") return "Riêng tư";
  if (folder.access === "public") return "Công khai";
  return `Kế thừa (${folder.isPrivate ? "riêng tư" : "công khai"})`;
}

/** Folder depth from its path, for indenting flat lists. */
export const folderDepth = (folder: FolderView) => folder.path.split("/").length - 1;
