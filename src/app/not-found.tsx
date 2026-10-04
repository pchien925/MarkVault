import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="text-5xl font-bold text-muted-foreground">404</p>
        <p className="mt-3 text-lg">Không tìm thấy trang này.</p>
        <Button asChild className="mt-6">
          <Link href="/">Về trang chủ</Link>
        </Button>
      </div>
    </div>
  );
}
