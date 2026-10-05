"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/http";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";
import type { SeoSettings } from "@/services/settings/seo.store";
import type { TagView } from "@/services/tags/types";

export const queryKeys = {
  folders: ["folders"] as const,
  docs: ["docs"] as const,
  tags: ["tags"] as const,
  seo: ["settings", "seo"] as const,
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
