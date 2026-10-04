"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/http";
import type { DocRecord } from "@/services/docs/types";
import type { FolderView } from "@/services/folders/types";

export const queryKeys = {
  folders: ["folders"] as const,
  docs: ["docs"] as const,
};

export function useFolders() {
  return useQuery({ queryKey: queryKeys.folders, queryFn: () => api<FolderView[]>("/api/folders") });
}

export function useDocs() {
  return useQuery({ queryKey: queryKeys.docs, queryFn: () => api<DocRecord[]>("/api/docs") });
}

/** After any write: both lists, since moving or deleting touches both. */
export function useInvalidateLibrary() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.folders }),
      client.invalidateQueries({ queryKey: queryKeys.docs }),
    ]);
}
