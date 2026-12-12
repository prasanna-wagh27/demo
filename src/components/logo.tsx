import { cn } from "@/lib/utils";

export function LogoGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#F76B15" />
      <rect x="6" y="8" width="9" height="5" rx="1" fill="#fff" />
      <rect x="17" y="8" width="9" height="5" rx="1" fill="#FED7AA" />
      <rect x="11.5" y="14.5" width="9" height="5" rx="1" fill="#fff" />
      <rect x="6" y="21" width="9" height="5" rx="1" fill="#FED7AA" />
      <rect x="17" y="21" width="9" height="5" rx="1" fill="#fff" />
    </svg>
  );
}
