"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/http";

/**
 * Shown in place of a private folder's content until its password is entered.
 * `folderId` is the governing private folder; `null` means it has no password
 * yet, so only the admin can read it.
 */
export function UnlockPanel({ folderId, folderName }: { folderId: string | null; folderName: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!folderId) {
    return (
      <div className="mx-auto mt-10 max-w-sm rounded-xl border bg-card p-6 text-center">
        <Lock className="mx-auto size-8 text-amber-600" />
        <p className="mt-3 font-medium">Nội dung riêng tư</p>
        <p className="mt-1 text-sm text-muted-foreground">Chỉ quản trị viên xem được thư mục này.</p>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api(`/api/folders/${folderId}/unlock`, { method: "POST", json: { password } });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-10 max-w-sm rounded-xl border bg-card p-6 shadow-sm">
      <div className="text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
          <Lock className="size-6" />
        </span>
        <h1 className="mt-3 text-lg font-semibold">
          {folderName ? `Thư mục “${folderName}” được bảo vệ` : "Nội dung được bảo vệ"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Nhập mật khẩu của thư mục để xem nội dung.</p>
      </div>
      <Input
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Mật khẩu thư mục"
        className="mt-5"
        aria-invalid={!!error}
      />
      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
      <Button type="submit" className="mt-4 w-full" disabled={pending || !password}>
        {pending ? <Loader2 className="animate-spin" /> : <KeyRound />}
        Mở khoá
      </Button>
    </form>
  );
}

/** Forgets this browser's unlock of a folder. */
export function RelockButton({ folderId }: { folderId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await api(`/api/folders/${folderId}/lock`, { method: "POST" }).catch(() => undefined);
        router.refresh();
      }}
    >
      <Lock /> Khoá lại
    </Button>
  );
}
