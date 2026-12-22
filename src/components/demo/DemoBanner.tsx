import "server-only";
import { env } from "@/config/env";
import { DemoLoginButton } from "./DemoLoginButton";

/** Top strip on the reading and admin pages of the public demo; renders nothing on a normal site. */
export function DemoBanner({ isAdmin }: { isAdmin: boolean }) {
  if (!env.DEMO_MODE) return null;
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b bg-accent px-4 py-2 text-center text-sm text-accent-foreground print:hidden"
    >
      <span>Bản demo dùng chung: đừng đăng thông tin riêng tư. Dữ liệu được đặt lại lúc 4:00 mỗi ngày.</span>
      {!isAdmin && <DemoLoginButton size="sm" />}
    </div>
  );
}
