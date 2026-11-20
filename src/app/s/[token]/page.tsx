import type { Metadata } from "next";
import { shareMetadata, ShareUnavailable, SharedDoc, SharedFolder } from "@/components/docs/SharedView";
import { resolveShare } from "@/services/shares/visit";

/** A share link's landing page: the doc it opens, or the root of the folder it opens. */

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await resolveShare((await params).token);
  if (!found) return shareMetadata(null);
  return shareMetadata(found.scope.kind === "doc" ? found.scope.doc.title : found.scope.root.name);
}

export default async function SharePage({ params }: Props) {
  const { token } = await params;
  const found = await resolveShare(token);
  if (!found) return <ShareUnavailable />;
  const { share, scope } = found;
  return scope.kind === "doc" ? (
    <SharedDoc token={token} share={share} scope={scope} doc={scope.doc} />
  ) : (
    <SharedFolder token={token} share={share} scope={scope} folder={scope.root} />
  );
}
