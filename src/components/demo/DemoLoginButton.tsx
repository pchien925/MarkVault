"use client";
import { useState } from "react";
import { Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";
import { notify } from "@/lib/toast";

export function DemoLoginButton({ next = "/admin", size }: { next?: string; size?: "sm" }) {
  const [pending, setPending] = useState(false);

  async function enter() {
    setPending(true);
    try {
      await api("/api/auth/demo", { method: "POST" });
      // A full navigation, so every server component re-reads the new cookie.
      window.location.assign(next);
    } catch (err) {
      notify.fromError(err);
      setPending(false);
    }
  }

  return (
    <Button type="button" size={size} onClick={enter} disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <LogIn />}
      Dùng thử với quyền quản trị
    </Button>
  );
}
