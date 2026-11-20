import { Editor } from "@/components/admin/Editor";
import { requireAdminPage } from "@/lib/auth";
import { listFolders, toFolderViews } from "@/services/folders/folders.store";

type Props = { searchParams: Promise<{ folder?: string }> };

export default async function NewDocPage({ searchParams }: Props) {
  await requireAdminPage();
  const { folder } = await searchParams;
  const folders = toFolderViews(await listFolders(), { isAdmin: true, grants: [] });
  const defaultFolderId = folders.some((f) => f.id === folder) ? folder : "";
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Tài liệu mới</h1>
      <Editor initialContent="" folders={folders} defaultFolderId={defaultFolderId} />
    </div>
  );
}
