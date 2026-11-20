import { notFound } from "next/navigation";
import { Editor } from "@/components/admin/Editor";
import { requireAdminPage } from "@/lib/auth";
import { getDoc, readDocContent } from "@/services/docs/docs.store";
import { listFolders, toFolderViews } from "@/services/folders/folders.store";

type Props = { params: Promise<{ id: string }> };

export default async function EditDocPage({ params }: Props) {
  await requireAdminPage();
  const { id } = await params;
  const doc = await getDoc(id);
  if (!doc) notFound();
  const [content, folders] = await Promise.all([readDocContent(id), listFolders()]);
  return (
    <div className="space-y-4">
      <h1 className="truncate text-xl font-semibold">Sửa: {doc.title}</h1>
      {/* Keyed so a save that changes `updatedAt` after refresh does not reset local edits mid-typing. */}
      <Editor key={doc.id} doc={doc} initialContent={content} folders={toFolderViews(folders, { isAdmin: true, grants: [] })} />
    </div>
  );
}
