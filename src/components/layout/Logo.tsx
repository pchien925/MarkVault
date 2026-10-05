import { cn } from "@/lib/cn";

/** Brand mark: stacked pages with an "M". Follows the theme's primary colour; mirrors `app/icon.svg`. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-5 shrink-0 text-primary", className)}>
      <rect x="9" y="2" width="20" height="22" rx="3" fill="currentColor" opacity=".35" />
      <rect x="3" y="7" width="20" height="23" rx="3" fill="currentColor" />
      <path
        d="M8 24V14l5 5 5-5v10"
        fill="none"
        className="stroke-primary-foreground"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
