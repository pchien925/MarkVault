"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { FileText, Loader2, Search } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";
import type { SearchHit } from "@/services/docs/types";

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/** Search box in the header; also opens with Ctrl/⌘+K or `/`. */
export function SearchCommand() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim(), 200);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { data: hits = [], isFetching } = useQuery({
    queryKey: ["search", q],
    queryFn: () => api<SearchHit[]>(`/api/docs?q=${encodeURIComponent(q)}`),
    enabled: open && q.length > 0,
    staleTime: 10_000,
  });

  return (
    <>
      <Button
        variant="outline"
        className="h-9 w-9 justify-center px-0 text-muted-foreground sm:w-56 sm:justify-start sm:px-3"
        onClick={() => setOpen(true)}
        aria-label="Tìm kiếm"
      >
        <Search />
        <span className="hidden sm:inline">Tìm kiếm…</span>
        <kbd className="ml-auto hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[10dvh] translate-y-0 gap-0 overflow-hidden p-0 sm:top-[15dvh]" closeButtonClassName="hidden">
          <DialogTitle className="sr-only">Tìm kiếm tài liệu</DialogTitle>
          <Command shouldFilter={false}>
            <div className="relative">
              <CommandInput value={query} onValueChange={setQuery} placeholder="Tìm theo tên, tag hoặc nội dung…" className="pr-10" />
              {isFetching && <Loader2 className="absolute right-3 top-3.5 size-5 animate-spin text-muted-foreground" />}
            </div>
            <CommandList>
              {q && !isFetching && <CommandEmpty>Không tìm thấy kết quả.</CommandEmpty>}
              {hits.map(({ doc, snippet }) => (
                <CommandItem
                  key={doc.id}
                  value={doc.id}
                  onSelect={() => {
                    setOpen(false);
                    router.push(`/d/${doc.slug}`);
                  }}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    {doc.title}
                  </span>
                  {snippet && (
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      {snippet.before}
                      <mark className="rounded bg-highlight px-0.5 text-foreground">{snippet.match}</mark>
                      {snippet.after}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
