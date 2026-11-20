"use client";
import { useEffect } from "react";

/** Counts this visit of a share link (see `api/shares/view/[token]`). Renders nothing. */
export function ShareViewBeacon({ token }: { token: string }) {
  useEffect(() => {
    void fetch(`/api/shares/view/${encodeURIComponent(token)}`, { method: "POST" }).catch(() => undefined);
  }, [token]);
  return null;
}
