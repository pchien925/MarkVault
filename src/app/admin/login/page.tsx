import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/LoginForm";
import { safeNextPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Đăng nhập", robots: { index: false } };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;
  // Only same-site paths, so the login page cannot be used as an open redirect.
  const target = safeNextPath(next);
  return (
    <div className="grid min-h-dvh place-items-center bg-muted/40 px-4">
      <LoginForm next={target} />
    </div>
  );
}
