"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Copy, FileText, Folder, Globe, Link2, Loader2, Trash2 } from "lucide-react";
import { formatDate } from "@/components/docs/DocList";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/http";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/reading";
import { notify } from "@/lib/toast";
import type { ShareKind, ShareStatus, ShareView } from "@/services/shares/types";
import { ConfirmButton } from "./ConfirmButton";
import { queryKeys, useShares } from "./queries";

export const SHARE_STATUS: Record<ShareStatus, { label: string; className: string }> = {
  active: { label: "Đang hoạt động", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" },
  exhausted: { label: "Hết lượt xem", className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" },
  expired: { label: "Hết hạn", className: "bg-muted text-muted-foreground" },
  revoked: { label: "Đã thu hồi", className: "bg-muted text-muted-foreground" },
};

/** What a link opens: one doc, or a folder and everything below it. */
export interface ShareTargetRef {
  kind: ShareKind;
  id: string;
  title: string;
  /**
   * Set when a plain link already opens all of it (`/d/<slug>`, `/f/<path>`):
   * then there is nothing to share a token for, and the server refuses one.
   */
  publicPath?: string;
}

/** `path` is site-relative, e.g. `/s/<token>`. */
async function copyLink(path: string) {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${path}`);
    notify.success("Đã copy link.");
  } catch {
    notify.error("Trình duyệt không cho copy, hãy copy thủ công.");
  }
}

function useInvalidateShares() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: queryKeys.shares });
}

/** One link: status, views, expiry, and copy / revoke / delete. `targetTitle` names what it opens. */
export function ShareRow({ share, targetTitle }: { share: ShareView; targetTitle?: string }) {
  const KindIcon = share.kind === "folder" ? Folder : FileText;
  const invalidate = useInvalidateShares();
  const status = SHARE_STATUS[share.status];
  const views = share.maxViews === null ? `${share.viewCount} lượt xem` : `${share.viewCount}/${share.maxViews} lượt xem`;
  const usable = share.status === "active" || share.status === "exhausted";

  return (
    <li className="flex flex-col gap-2 px-2 py-3 text-sm sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", status.className)}>{status.label}</span>
          {targetTitle && (
            <span className="inline-flex min-w-0 items-center gap-1 font-medium">
              <KindIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label={share.kind === "folder" ? "Thư mục" : "Tài liệu"} />
              <span className="truncate">{targetTitle}</span>
            </span>
          )}
          {share.label && <span className="min-w-0 truncate text-muted-foreground">{share.label}</span>}
        </div>
        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span>{views}</span>
          <span title={formatDate(share.expiresAt)}>hết hạn {formatRelative(share.expiresAt)}</span>
          {share.lastViewedAt && <span title={formatDate(share.lastViewedAt)}>xem gần nhất {formatRelative(share.lastViewedAt)}</span>}
          <span>tạo {formatDate(share.createdAt)}</span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {usable && (
          <Button variant="ghost" size="iconSm" onClick={() => copyLink(`/s/${share.token}`)} aria-label="Copy link" title="Copy link">
            <Copy />
          </Button>
        )}
        {usable && (
          <ConfirmButton
            variant="ghost"
            size="iconSm"
            aria-label="Thu hồi"
            title="Thu hồi"
            confirmTitle="Thu hồi link này?"
            description="Người đang giữ link sẽ không mở được nữa. Không thể hoàn tác."
            confirmLabel="Thu hồi"
            onConfirm={async () => {
              await api(`/api/shares/${share.id}`, { method: "PATCH", json: { revoked: true } });
              await invalidate();
            }}
          >
            <Ban />
          </ConfirmButton>
        )}
        <ConfirmButton
          variant="ghost"
          size="iconSm"
          className="text-destructive"
          aria-label="Xoá"
          title="Xoá"
          confirmTitle="Xoá link này?"
          description="Link ngừng hoạt động và bị xoá khỏi danh sách."
          onConfirm={async () => {
            await api(`/api/shares/${share.id}`, { method: "DELETE" });
            await invalidate();
          }}
        >
          <Trash2 />
        </ConfirmButton>
      </div>
    </li>
  );
}

const EXPIRY_PRESETS = [
  { value: "1h", label: "1 giờ", hours: 1 },
  { value: "1d", label: "1 ngày", hours: 24 },
  { value: "7d", label: "7 ngày", hours: 24 * 7 },
  { value: "30d", label: "30 ngày", hours: 24 * 30 },
] as const;

/** `YYYY-MM-DDTHH:mm` in local time, what `<input type="datetime-local">` takes. */
function toLocalInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function CreateShareForm({ target }: { target: ShareTargetRef }) {
  const invalidate = useInvalidateShares();
  const [preset, setPreset] = useState<string>("7d");
  const [customAt, setCustomAt] = useState(() => toLocalInput(new Date(Date.now() + 3 * 86_400_000)));
  const [maxViews, setMaxViews] = useState("");
  const [label, setLabel] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const hours = EXPIRY_PRESETS.find((p) => p.value === preset)?.hours;
      const expiresAt = hours ? new Date(Date.now() + hours * 3_600_000) : new Date(customAt);
      if (Number.isNaN(expiresAt.getTime())) throw new Error("Thời điểm hết hạn không hợp lệ.");
      const share = await api<ShareView>("/api/shares", {
        method: "POST",
        json: {
          kind: target.kind,
          targetId: target.id,
          expiresAt: expiresAt.toISOString(),
          maxViews: maxViews ? Number(maxViews) : null,
          label: label.trim() || null,
        },
      });
      await invalidate();
      setLabel("");
      setMaxViews("");
      await copyLink(`/s/${share.token}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="share-expiry">Hết hạn sau</Label>
          <Select id="share-expiry" value={preset} onChange={(e) => setPreset(e.target.value)}>
            {EXPIRY_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
            <option value="custom">Chọn thời điểm…</option>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="share-max">Số lượt xem tối đa</Label>
          <Input
            id="share-max"
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            value={maxViews}
            onChange={(e) => setMaxViews(e.target.value)}
            placeholder="Không giới hạn"
          />
        </div>
        {preset === "custom" && (
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="share-at">Hết hạn lúc</Label>
            <Input id="share-at" type="datetime-local" value={customAt} onChange={(e) => setCustomAt(e.target.value)} required />
          </div>
        )}
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="share-label">Ghi chú (tuỳ chọn)</Label>
          <Input id="share-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} placeholder="VD: gửi anh A" />
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Link2 />}
        Tạo link &amp; copy
      </Button>
    </form>
  );
}

/** Create and manage the share links of one doc or folder. */
export function ShareDialog({ target, onClose }: { target: ShareTargetRef; onClose: () => void }) {
  const shares = useShares(target);
  const isFolder = target.kind === "folder";
  const { publicPath } = target;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="pr-8">
            Chia sẻ {isFolder ? "thư mục" : "bài"} — {target.title}
          </DialogTitle>
          <DialogDescription>
            {publicPath
              ? `${isFolder ? "Thư mục này và mọi thư mục con" : "Bài này"} đã công khai: ai có link thường cũng xem được, không cần link chia sẻ.`
              : isFolder
              ? "Người có link đọc được mọi tài liệu trong thư mục này và các thư mục con (kể cả thư mục con có mật khẩu riêng), và chỉ những tài liệu đó"
              : "Người có link đọc được riêng bài này, không xem được bài nào khác"}
            {!publicPath && ", không cần mật khẩu, cho tới khi link hết hạn hoặc bị thu hồi."}
          </DialogDescription>
        </DialogHeader>
        {publicPath ? (
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <Globe className="size-5 shrink-0 text-muted-foreground" />
            <code className="min-w-0 flex-1 truncate text-sm">{publicPath}</code>
            <Button type="button" size="sm" onClick={() => copyLink(publicPath)}>
              <Copy /> Copy link
            </Button>
          </div>
        ) : (
          <CreateShareForm target={target} />
        )}
        {shares.isPending ? (
          <div className="grid place-items-center py-6 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : shares.isError ? (
          <p className="text-sm text-destructive">{shares.error.message}</p>
        ) : shares.data.length === 0 ? (
          !publicPath && <p className="text-sm text-muted-foreground">Chưa có link nào cho {isFolder ? "thư mục" : "bài"} này.</p>
        ) : (
          <ul className="-mx-2 divide-y">
            {/* Links made while it was still private keep working, so they stay here to revoke. */}
            {shares.data.map((s) => (
              <ShareRow key={s.id} share={s} />
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A button that opens `ShareDialog`, holding the open state for server pages. */
export function ShareButton({ target, iconOnly }: { target: ShareTargetRef; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={iconOnly ? "ghost" : "outline"}
        size={iconOnly ? "iconSm" : "sm"}
        onClick={() => setOpen(true)}
        aria-label="Chia sẻ"
        title="Tạo link chia sẻ tạm thời"
      >
        <Link2 />
        {!iconOnly && "Chia sẻ"}
      </Button>
      {open && <ShareDialog target={target} onClose={() => setOpen(false)} />}
    </>
  );
}
