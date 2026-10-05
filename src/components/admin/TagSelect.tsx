"use client";
import { useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Loader2, Plus, X } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { inputClass } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import { api } from "@/lib/http";
import { queryKeys, useTags } from "./queries";

/**
 * Multi-select over the tag registry. Typing a name that does not exist yet
 * offers to create it on the spot; the tags page handles renames and deletes.
 */
export function TagSelect({
  value,
  onChange,
  id,
  disabled,
  placeholder = "Chọn tag…",
  allowCreate = true,
  className,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  allowCreate?: boolean;
  className?: string;
}) {
  const tags = useTags();
  const client = useQueryClient();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Selected names show up even before a refetch brings a just-created tag.
  const names = [...new Set([...(tags.data ?? []).map((t) => t.name), ...value])].sort((a, b) => a.localeCompare(b));
  const typed = query.trim().toLowerCase();
  const canCreate = allowCreate && typed.length > 0 && typed.length <= 40 && !names.includes(typed);

  function toggle(name: string) {
    onChange(value.includes(name) ? value.filter((v) => v !== name) : [...value, name]);
  }

  async function create() {
    setCreating(true);
    setError(null);
    try {
      const { name } = await api<{ name: string }>("/api/tags", { method: "POST", json: { name: typed } });
      await client.invalidateQueries({ queryKey: queryKeys.tags });
      if (!value.includes(name)) onChange([...value, name]);
      setQuery("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
      modal
    >
      <PopoverTrigger asChild disabled={disabled}>
        <div
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-disabled={disabled}
          tabIndex={disabled ? -1 : 0}
          // A div (the chips hold buttons), so open it from the keyboard by hand.
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
            }
          }}
          className={cn(
            inputClass,
            "h-auto min-h-10 cursor-pointer flex-wrap items-center gap-1 py-1.5 pr-8 relative",
            disabled && "pointer-events-none opacity-50",
            className,
          )}
        >
          {value.length === 0 ? (
            <span className="text-muted-foreground">{placeholder}</span>
          ) : (
            value.map((name) => (
              <span key={name} className="inline-flex min-w-0 max-w-full items-center gap-0.5 rounded-full bg-muted py-0.5 pl-2 pr-1 text-xs">
                <span className="truncate">{name}</span>
                <button
                  type="button"
                  className="shrink-0 cursor-pointer rounded-full p-0.5 hover:bg-background"
                  aria-label={`Bỏ tag ${name}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(name);
                  }}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))
          )}
          <ChevronDown className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        </div>
      </PopoverTrigger>
      <PopoverContent id={listId} className="w-[var(--radix-popover-trigger-width)] min-w-56">
        <Command>
          <CommandInput value={query} onValueChange={setQuery} placeholder="Tìm hoặc tạo tag…" className="h-10 px-3 text-sm" />
          <CommandList className="max-h-64">
            {tags.isPending ? (
              <div className="grid place-items-center py-6 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
              </div>
            ) : (
              <>
                {!canCreate && <CommandEmpty>Không có tag nào.</CommandEmpty>}
                {names.map((name) => (
                  <CommandItem key={name} value={name} onSelect={() => toggle(name)} className="flex-row items-center gap-2">
                    <Check className={cn("size-4", value.includes(name) ? "opacity-100" : "opacity-0")} />
                    {name}
                  </CommandItem>
                ))}
                {canCreate && (
                  <CommandItem value={`+ ${typed}`} onSelect={create} disabled={creating} className="flex-row items-center gap-2">
                    {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                    Tạo tag “{typed}”
                  </CommandItem>
                )}
              </>
            )}
          </CommandList>
          {error && <p className="border-t px-3 py-2 text-xs text-destructive">{error}</p>}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
