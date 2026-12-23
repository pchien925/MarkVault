import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/LoginForm";
import { DemoLoginButton } from "@/components/demo/DemoLoginButton";
import { env } from "@/config/env";
import { safeNextPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Đăng nhập", robots: { index: false } };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;
  // Only same-site paths, so the login page cannot be used as an open redirect.
  const target = safeNextPath(next);
  return (
    <div className="grid min-h-dvh place-items-center bg-muted/40 px-4">
      {env.DEMO_MODE ? (
        <div className="w-full max-w-sm space-y-3 rounded-xl border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold">Bản demo MarkVault</h1>
          <p className="text-sm text-muted-foreground">Không cần tài khoản hay mật khẩu.</p>
          <DemoLoginButton next={target} />
        </div>
      ) : (
        <LoginForm next={target} />
      )}
    </div>
  );
}
