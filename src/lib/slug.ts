/**
 * Lowercase ASCII words joined by `-`, with Vietnamese diacritics folded
 * (`Ghi chú đầu tiên` → `ghi-chu-dau-tien`).
 */
export function slugify(input: string): string {
  return foldDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Strips combining marks and maps đ/Đ, for slugs and accent-insensitive search. */
export function foldDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

/** `base`, or `base-2`, `base-3`… — the first one `taken` says is free. */
export function uniqueSlug(base: string, taken: (slug: string) => boolean, fallback = "untitled"): string {
  const root = base || fallback;
  if (!taken(root)) return root;
  for (let i = 2; ; i++) {
    const candidate = `${root}-${i}`;
    if (!taken(candidate)) return candidate;
  }
}
