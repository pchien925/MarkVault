import type { Metadata } from "next";
import { shareMetadata, ShareUnavailable, SharedFolder } from "@/components/docs/SharedView";
import { resolveShare, scopeFolder } from "@/services/shares/visit";

/** A folder below the root of a folder link; its path starts at that root, so it cannot leave it. */

type Props = { params: Promise<{ token: string; path: string[] }> };

async function load(params: Props["params"]) {
  const { token, path } = await params;
  const found = await resolveShare(token);
  const folder = found && scopeFolder(found.scope, path.map(decodeURIComponent));
  return found?.scope.kind === "folder" && folder ? { token, share: found.share, scope: found.scope, folder } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return shareMetadata((await load(params))?.folder.name ?? null);
}

export default async function SharedFolderPage({ params }: Props) {
  const found = await load(params);
  if (!found) return <ShareUnavailable />;
  return <SharedFolder {...found} />;
}
