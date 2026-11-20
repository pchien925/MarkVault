import type { Metadata } from "next";
import { shareMetadata, ShareUnavailable, SharedDoc } from "@/components/docs/SharedView";
import { resolveShare, scopeDoc } from "@/services/shares/visit";

/** One doc of a folder link, only while it sits somewhere inside that folder. */

type Props = { params: Promise<{ token: string; slug: string }> };

async function load(params: Props["params"]) {
  const { token, slug } = await params;
  const found = await resolveShare(token);
  const doc = found && scopeDoc(found.scope, decodeURIComponent(slug));
  return found && doc ? { token, share: found.share, scope: found.scope, doc } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return shareMetadata((await load(params))?.doc.title ?? null);
}

export default async function SharedDocPage({ params }: Props) {
  const found = await load(params);
  if (!found) return <ShareUnavailable />;
  return <SharedDoc {...found} />;
}
