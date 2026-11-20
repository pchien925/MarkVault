"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/http";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import type { SeoSettings } from "@/services/settings/seo.store";
import type { ShareKind, ShareView } from "@/services/shares/types";
import type { TagView } from "@/services/tags/types";

export const queryKeys = {
  folders: ["folders"] as const,
  docs: ["docs"] as const,
  tags: ["tags"] as const,
  seo: ["settings", "seo"] as const,
  shares: ["shares"] as const,
};

export function useSeoSettings() {
  return useQuery({ queryKey: queryKeys.seo, queryFn: () => api<SeoSettings>("/api/settings/seo") });
}

export function useFolders() {
  return useQuery({ queryKey: queryKeys.folders, queryFn: () => api<FolderView[]>("/api/folders") });
}

export function useDocs() {
  return useQuery({ queryKey: queryKeys.docs, queryFn: () => api<DocRecord[]>("/api/docs") });
}

export function useTags() {
  return useQuery({ queryKey: queryKeys.tags, queryFn: () => api<TagView[]>("/api/tags") });
}

/** Every share link, or one doc's or folder's. Keyed under `shares` so one invalidation covers both. */
export function useShares(target?: { kind: ShareKind; id: string }) {
  return useQuery({
    queryKey: target ? [...queryKeys.shares, target.kind, target.id] : queryKeys.shares,
    queryFn: () =>
      api<ShareView[]>(
        target ? `/api/shares?kind=${target.kind}&targetId=${encodeURIComponent(target.id)}` : "/api/shares",
      ),
  });
}

/** After any write: every list, since moving, retagging or deleting touches several. */
export function useInvalidateLibrary() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.folders }),
      client.invalidateQueries({ queryKey: queryKeys.docs }),
      client.invalidateQueries({ queryKey: queryKeys.tags }),
    ]);
}
