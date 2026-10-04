"use client";
import { Select } from "@/components/ui/input";
import type { FolderView } from "@/services/folders/types";

/**
 * `<select>` of every folder, indented by depth. Native on purpose: on phones
 * it opens the system picker, which beats any custom dropdown.
 * `value` uses `""` for the top level.
 */
export function FolderSelect({
  folders,
  value,
  onChange,
  exclude,
  rootLabel = "— Không thuộc thư mục —",
  ...props
}: {
  folders: FolderView[];
  value: string;
  onChange: (value: string) => void;
  /** A folder (and its subtree) that cannot be picked — moving a folder into itself. */
  exclude?: FolderView;
  rootLabel?: string;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange">) {
  const options = exclude
    ? folders.filter((f) => f.id !== exclude.id && !f.path.startsWith(`${exclude.path}/`))
    : folders;
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} {...props}>
      <option value="">{rootLabel}</option>
      {options.map((f) => (
        <option key={f.id} value={f.id}>
          {"  ".repeat(f.path.split("/").length - 1)}
          {f.name}
          {f.access === "private" ? " 🔒" : ""}
        </option>
      ))}
    </Select>
  );
}
