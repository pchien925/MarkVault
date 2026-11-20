"use client";
import { useState } from "react";
import { Link2, Loader2 } from "lucide-react";
import { Select } from "@/components/ui/input";
import type { ShareStatus } from "@/services/shares/types";
import { PageHeader } from "./PageHeader";
import { useDocs, useFolders, useShares } from "./queries";
import { SHARE_STATUS, ShareRow } from "./ShareLinks";

type Filter = ShareStatus | "all";

/** Every share link across docs and folders. New links are made from a doc or a folder. */
export function SharesManager() {
  const shares = useShares();
  const docs = useDocs();
  const folders = useFolders();
  const [filter, setFilter] = useState<Filter>("active");
  const titles = {
    doc: new Map((docs.data ?? []).map((d) => [d.id, d.title])),
    folder: new Map((folders.data ?? []).map((f) => [f.id, f.name])),
  };

  const header = (
    <PageHeader
      title="Link chia sẻ"
      actions={
        <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Lọc theo trạng thái" className="h-9 w-44">
          <option value="all">Tất cả</option>
          {(Object.keys(SHARE_STATUS) as ShareStatus[]).map((s) => (
            <option key={s} value={s}>
              {SHARE_STATUS[s].label}
            </option>
          ))}
        </Select>
      }
    />
  );

  if (shares.isPending) {
    return (
      <>
        {header}
        <div className="grid place-items-center py-20 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
        </div>
      </>
    );
  }
  if (shares.isError) return <p className="text-destructive">{shares.error.message}</p>;

  const shown = shares.data.filter((s) => filter === "all" || s.status === filter);
  return (
    <>
      {header}
      <section className="rounded-xl border bg-card p-2 sm:p-3">
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
            <Link2 className="size-8" />
            <p>
              {shares.data.length === 0
                ? "Chưa có link nào. Bấm “Chia sẻ” ở một bài hoặc một thư mục để tạo link."
                : "Không có link nào ở trạng thái này."}
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {shown.map((s) => (
              <ShareRow
                key={s.id}
                share={s}
                targetTitle={titles[s.kind].get(s.targetId) ?? (s.kind === "folder" ? "(thư mục đã xoá)" : "(bài đã xoá)")}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
