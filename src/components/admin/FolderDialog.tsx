"use client";
import { useState } from "react";
import { Globe, Loader2, Lock, CornerLeftUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { api } from "@/lib/http";
import { cn } from "@/lib/cn";
import type { FolderAccess, FolderView } from "@/services/folders/types";
import { FolderSelect } from "./FolderSelect";
import { useInvalidateLibrary } from "./queries";

const ACCESS_OPTIONS: { value: FolderAccess; label: string; hint: string; icon: typeof Globe }[] = [
  { value: "inherit", label: "Kế thừa", hint: "Theo thư mục cha", icon: CornerLeftUp },
  { value: "public", label: "Công khai", hint: "Ai có link đều xem được", icon: Globe },
  { value: "private", label: "Riêng tư", hint: "Cần mật khẩu để xem", icon: Lock },
];

/**
 * Create a folder (`folder` unset) or edit one. A private folder needs a
 * password; when editing one that has a password, leaving the field empty
 * keeps it, and setting a new one logs out everyone who unlocked it before.
 */
export function FolderDialog({
  open,
  onOpenChange,
  folders,
  folder,
  defaultParentId = "",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: FolderView[];
  folder?: FolderView;
  defaultParentId?: string;
}) {
  const invalidate = useInvalidateLibrary();
  const [name, setName] = useState(folder?.name ?? "");
  const [parentId, setParentId] = useState(folder?.parentId ?? defaultParentId);
  const [access, setAccess] = useState<FolderAccess>(folder?.access ?? "inherit");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const parent = folders.find((f) => f.id === parentId);
  const keepsPassword = !!folder?.hasPassword;
  const needsPassword = access === "private" && !keepsPassword;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const body = {
      name,
      parentId: parentId || null,
      access,
      ...(access === "private" && password ? { password } : {}),
    };
    try {
      if (folder) await api(`/api/folders/${folder.id}`, { method: "PATCH", json: body });
      else await api("/api/folders", { method: "POST", json: body });
      await invalidate();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{folder ? "Sửa thư mục" : "Thư mục mới"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="folder-name">Tên</Label>
            <Input id="folder-name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="folder-parent">Nằm trong</Label>
            <FolderSelect
              id="folder-parent"
              folders={folders}
              value={parentId}
              onChange={setParentId}
              exclude={folder}
              rootLabel="— Cấp cao nhất —"
            />
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Quyền xem</legend>
            <div className="grid grid-cols-3 gap-2">
              {ACCESS_OPTIONS.map(({ value, label, hint, icon: Icon }) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-2.5 text-center text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    access === value ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted",
                  )}
                >
                  <input type="radio" name="access" value={value} checked={access === value} onChange={() => setAccess(value)} className="sr-only" />
                  <Icon className="size-4" />
                  <span className="font-medium">{label}</span>
                  <span className="hidden text-xs text-muted-foreground sm:block">{hint}</span>
                </label>
              ))}
            </div>
            {access === "inherit" && (
              <p className="text-xs text-muted-foreground">
                Hiện tại: {parent?.isPrivate ? "riêng tư (dùng mật khẩu của thư mục cha)" : "công khai"}.
              </p>
            )}
          </fieldset>

          {access === "private" && (
            <div className="space-y-1.5">
              <Label htmlFor="folder-password">{keepsPassword ? "Đổi mật khẩu" : "Mật khẩu thư mục"}</Label>
              <Input
                id="folder-password"
                type="password"
                autoComplete="new-password"
                required={needsPassword}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={keepsPassword ? "Để trống để giữ mật khẩu hiện tại" : ""}
              />
              {keepsPassword && password && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Người đã mở khoá bằng mật khẩu cũ sẽ phải nhập lại.
                </p>
              )}
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" disabled={pending || !name.trim() || (needsPassword && !password)}>
              {pending && <Loader2 className="animate-spin" />}
              {folder ? "Lưu" : "Tạo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
