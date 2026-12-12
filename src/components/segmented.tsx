import { cn } from "@/lib/utils";

/** One compact switch used for every filter and range picker: a grey track with a white active segment. */
export function Segmented<T extends string>({
  value,
  onChange,
  items,
  label,
  testPrefix,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { id: T; label: string; count?: number }[];
  label: string;
  testPrefix?: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex max-w-full gap-0.5 self-start overflow-x-auto rounded-lg bg-muted p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      {items.map((it) => {
        const active = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            data-testid={testPrefix ? `${testPrefix}-${it.id}` : undefined}
            aria-pressed={active}
            onClick={() => onChange(it.id)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
              active ? "bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.1)]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {it.label}
            {it.count !== undefined && <span className="tnum text-xs font-medium text-muted-foreground">{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
